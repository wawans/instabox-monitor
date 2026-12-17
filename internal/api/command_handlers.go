package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"instabox-monitor/internal/execmgr"
	"instabox-monitor/internal/store"
)

func (s *Server) handleListCommandJobs(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	view := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("view")))
	pinnedParam := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("pinned")))
	pinnedOnly := pinnedParam == "1" || pinnedParam == "true"

	limit := 50
	if rawLimit := r.URL.Query().Get("limit"); rawLimit != "" {
		if n, err := strconv.Atoi(rawLimit); err == nil && n > 0 && n <= 200 {
			limit = n
		}
	}

	activeIDs := s.execMgr.ActiveJobIDs()

	if view == "saved" {
		saved, err := s.store.ListSavedCommands(r.Context(), limit, q)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "internal", err.Error())
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"saved":        saved,
			"activeJobIds": activeIDs,
		})
		return
	}

	jobs, err := s.store.ListCommandJobs(r.Context(), limit, q, pinnedOnly)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"jobs":         jobs,
		"activeJobIds": activeIDs,
	})
}

func (s *Server) handleCreateCommandJob(w http.ResponseWriter, r *http.Request) {
	var req execmgr.StartJobRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "invalid JSON payload")
		return
	}

	job, err := s.execMgr.StartJob(req)
	if err != nil {
		if errors.Is(err, execmgr.ErrInvalidRequest) {
			writeError(w, http.StatusBadRequest, "invalid_request", err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, "internal", err.Error())
		return
	}

	writeJSON(w, http.StatusAccepted, job)
}

func (s *Server) handleGetCommandJob(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	job, err := s.execMgr.GetJob(r.Context(), jobID)
	if err != nil {
		writeUpstreamError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, job)
}

func (s *Server) handleStreamCommandJob(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "sse_unsupported", "streaming unsupported")
		return
	}

	jobID := r.PathValue("jobId")
	snap, ch, unsub, err := s.execMgr.SubscribeJob(r.Context(), jobID)
	if err != nil {
		writeUpstreamError(w, err)
		return
	}
	defer unsub()

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	writeSSE := func(evName string, payload any) {
		b, _ := json.Marshal(payload)
		_, _ = fmt.Fprintf(w, "event: %s\ndata: %s\n\n", evName, b)
		flusher.Flush()
	}

	writeSSE("snapshot", execmgr.JobStreamEvent{
		Event: "snapshot",
		Job:   &snap,
	})

	heartbeat := time.NewTicker(15 * time.Second)
	defer heartbeat.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case <-heartbeat.C:
			_, _ = fmt.Fprint(w, ": ping\n\n")
			flusher.Flush()
		case ev, open := <-ch:
			if !open {
				return
			}
			writeSSE(ev.Event, ev)
		}
	}
}

func (s *Server) handleCancelCommandJob(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	if err := s.execMgr.CancelJob(jobID); err != nil {
		if errors.Is(err, execmgr.ErrJobNotActive) {
			writeError(w, http.StatusConflict, "job_not_active", err.Error())
			return
		}
		writeUpstreamError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleCancelCommandTarget(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	accountID := r.PathValue("accountId")
	machineID := r.PathValue("machineId")

	if err := s.execMgr.CancelTarget(jobID, accountID, machineID); err != nil {
		if errors.Is(err, execmgr.ErrJobNotActive) {
			writeError(w, http.StatusConflict, "target_not_active", err.Error())
			return
		}
		writeUpstreamError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleUpdateCommandJob(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	var req struct {
		Pinned bool `json:"pinned"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "invalid JSON payload")
		return
	}
	if err := s.store.SetCommandJobPinned(r.Context(), jobID, req.Pinned); err != nil {
		writeUpstreamError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "pinned": req.Pinned})
}

func (s *Server) handleDeleteCommandJob(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	if err := s.store.DeleteCommandJob(r.Context(), jobID); err != nil {
		if errors.Is(err, store.ErrJobRunning) {
			writeError(w, http.StatusConflict, "job_running", err.Error())
			return
		}
		writeUpstreamError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
