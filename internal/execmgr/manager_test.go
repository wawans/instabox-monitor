package execmgr

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"instabox-monitor/internal/config"
	"instabox-monitor/internal/crypto"
	"instabox-monitor/internal/instabox"
	"instabox-monitor/internal/poller"
	"instabox-monitor/internal/store"
)

type testPoller struct {
	client   *instabox.Client
	accounts map[string]store.Account
	snaps    map[string]poller.AccountCache
	broker   *poller.Broker
	syncs    atomic.Int32
}

func (p *testPoller) ClientForAccount(ctx context.Context, accountID string) (*instabox.Client, store.Account, error) {
	acc, ok := p.accounts[accountID]
	if !ok {
		return nil, store.Account{}, store.ErrNotFound
	}
	return p.client, acc, nil
}

func (p *testPoller) SnapshotCopy() map[string]poller.AccountCache {
	return p.snaps
}

func (p *testPoller) SyncNow(accountID string) {
	p.syncs.Add(1)
}

func (p *testPoller) Broker() *poller.Broker {
	return p.broker
}

func setupExecMgrTest(t *testing.T, handler http.HandlerFunc) (*Manager, *store.Store, *testPoller) {
	t.Helper()
	dir := t.TempDir()
	st, err := store.Open(dir)
	if err != nil {
		t.Fatalf("store.Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	ciph, err := crypto.New("execmgr-test-key", dir)
	if err != nil {
		t.Fatalf("crypto.New: %v", err)
	}
	_ = config.Config{}
	enc, _ := ciph.Encrypt("ibk_test")

	acc1, err := st.CreateAccount(context.Background(), store.Account{
		ID:         "acc-1",
		Name:       "Prod",
		APIKeyEnc:  enc,
		APIKeyHash: "h1",
		KeyHint:    "ibk_••••1111",
		Enabled:    true,
		Source:     store.SourceUI,
	})
	if err != nil {
		t.Fatalf("CreateAccount: %v", err)
	}
	accRO, err := st.CreateAccount(context.Background(), store.Account{
		ID:         "acc-ro",
		Name:       "ReadOnly",
		APIKeyEnc:  enc,
		APIKeyHash: "h2",
		KeyHint:    "ibk_••••2222",
		Enabled:    true,
		ReadOnly:   true,
		Source:     store.SourceUI,
	})
	if err != nil {
		t.Fatalf("CreateAccount RO: %v", err)
	}

	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)

	tp := &testPoller{
		client: instabox.NewClient(srv.URL, "ibk_test"),
		accounts: map[string]store.Account{
			acc1.ID:  acc1,
			accRO.ID: accRO,
		},
		snaps: map[string]poller.AccountCache{
			acc1.ID: {
				AccountID: acc1.ID,
				Machines: []instabox.Machine{
					{ID: "m_run", Name: "web-1", State: "running"},
					{ID: "m_susp", Name: "worker-1", State: "suspended"},
					{ID: "m_hang", Name: "hang-1", State: "running"},
				},
			},
			accRO.ID: {
				AccountID: accRO.ID,
				Machines: []instabox.Machine{
					{ID: "m_ro", Name: "ro-1", State: "running"},
				},
			},
		},
		broker: poller.NewBroker(),
	}

	mgr := NewManager(context.Background(), st, tp, nil)
	t.Cleanup(mgr.Stop)
	return mgr, st, tp
}

func TestExecMgrDetachedSurvivalAndWakeAndRun(t *testing.T) {
	var suspState atomic.Value
	suspState.Store("suspended")

	mgr, st, tp := setupExecMgrTest(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/machines/m_run":
			_ = json.NewEncoder(w).Encode(instabox.Machine{ID: "m_run", Name: "web-1", State: "running"})
		case "/v1/machines/m_susp":
			_ = json.NewEncoder(w).Encode(instabox.Machine{ID: "m_susp", Name: "worker-1", State: suspState.Load().(string)})
		case "/v1/machines/m_susp/resume":
			suspState.Store("running")
			_ = json.NewEncoder(w).Encode(instabox.Operation{ID: "op_wake_1", MachineID: "m_susp", Type: "resume", State: "running"})
		case "/v1/operations/op_wake_1":
			_ = json.NewEncoder(w).Encode(instabox.Operation{ID: "op_wake_1", MachineID: "m_susp", Type: "resume", State: "succeeded"})
		case "/v1/machines/m_run/exec":
			w.Header().Set("Content-Type", "text/event-stream")
			fl, _ := w.(http.Flusher)
			_, _ = fmt.Fprint(w, "event: stdout\ndata: {\"data\":\"chunk1\\n\"}\n\n")
			fl.Flush()
			time.Sleep(60 * time.Millisecond)
			_, _ = fmt.Fprint(w, "event: stdout\ndata: {\"data\":\"chunk2\\n\"}\n\n")
			_, _ = fmt.Fprint(w, "event: exit\ndata: {\"stdout\":\"\",\"stderr\":\"\",\"exitCode\":0,\"timedOut\":false,\"truncated\":false}\n\n")
			fl.Flush()
		case "/v1/machines/m_susp/exec":
			w.Header().Set("Content-Type", "text/event-stream")
			_, _ = fmt.Fprint(w, "event: stdout\ndata: {\"data\":\"woken ok\\n\"}\n\n")
			_, _ = fmt.Fprint(w, "event: exit\ndata: {\"stdout\":\"\",\"stderr\":\"\",\"exitCode\":0,\"timedOut\":false,\"truncated\":false}\n\n")
		default:
			http.NotFound(w, r)
		}
	})

	job, err := mgr.StartJob(StartJobRequest{
		Cmd:            "sudo apt update -y",
		Cwd:            "/data/home",
		Envs:           map[string]string{"SECRET_TOKEN": "super-secret"},
		Stdin:          "secret-stdin-value",
		TimeoutSeconds: 120,
		WakeBeforeRun:  true,
		Targets: []TargetRef{
			{AccountID: "acc-1", MachineID: "m_run"},
			{AccountID: "acc-1", MachineID: "m_susp"},
			{AccountID: "acc-ro", MachineID: "m_ro"},
		},
	})
	if err != nil {
		t.Fatalf("StartJob: %v", err)
	}

	// Subscribe and immediately unsubscribe mid-flight to verify detached survival.
	_, ch, unsub, err := mgr.SubscribeJob(context.Background(), job.ID)
	if err != nil {
		t.Fatalf("SubscribeJob: %v", err)
	}
	select {
	case <-ch:
	case <-time.After(time.Second):
	}
	unsub()

	// Wait for background job completion.
	deadline := time.Now().Add(5 * time.Second)
	var final store.CommandJob
	for time.Now().Before(deadline) {
		final, err = st.GetCommandJob(context.Background(), job.ID)
		if err == nil && final.Status != "running" {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}

	if final.Status != "completed" || final.SucceededCount != 2 || final.SkippedCount != 1 {
		t.Fatalf("unexpected final job state: %+v", final)
	}
	if len(final.EnvNames) != 1 || final.EnvNames[0] != "SECRET_TOKEN" || !final.HasStdin {
		t.Fatalf("expected Zero-Leak metadata envNames=[SECRET_TOKEN] hasStdin=true, got %+v", final)
	}
	if tp.syncs.Load() == 0 {
		t.Errorf("expected SyncNow to be triggered after waking suspended VM")
	}

	byVM := make(map[string]store.CommandJobTarget)
	for _, tgt := range final.Targets {
		byVM[tgt.MachineID] = tgt
	}
	if byVM["m_run"].Stdout != "chunk1\nchunk2\n" || byVM["m_run"].Status != "succeeded" {
		t.Fatalf("unexpected m_run result: %+v", byVM["m_run"])
	}
	if byVM["m_susp"].Stdout != "woken ok\n" || byVM["m_susp"].Status != "succeeded" {
		t.Fatalf("unexpected m_susp result: %+v", byVM["m_susp"])
	}
	if byVM["m_ro"].Status != "skipped" {
		t.Fatalf("expected m_ro skipped, got %+v", byVM["m_ro"])
	}
}

func TestExecMgrCancelSingleTargetDoesNotStopOthers(t *testing.T) {
	hangStarted := make(chan struct{})
	mgr, st, _ := setupExecMgrTest(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/machines/m_run":
			_ = json.NewEncoder(w).Encode(instabox.Machine{ID: "m_run", Name: "web-1", State: "running"})
		case "/v1/machines/m_hang":
			_ = json.NewEncoder(w).Encode(instabox.Machine{ID: "m_hang", Name: "hang-1", State: "running"})
		case "/v1/machines/m_run/exec":
			time.Sleep(80 * time.Millisecond)
			w.Header().Set("Content-Type", "text/event-stream")
			_, _ = fmt.Fprint(w, "event: stdout\ndata: {\"data\":\"fast ok\\n\"}\n\n")
			_, _ = fmt.Fprint(w, "event: exit\ndata: {\"stdout\":\"\",\"stderr\":\"\",\"exitCode\":0,\"timedOut\":false,\"truncated\":false}\n\n")
		case "/v1/machines/m_hang/exec":
			w.Header().Set("Content-Type", "text/event-stream")
			fl, _ := w.(http.Flusher)
			_, _ = fmt.Fprint(w, "event: stdout\ndata: {\"data\":\"hanging...\\n\"}\n\n")
			fl.Flush()
			select {
			case <-hangStarted:
			default:
				close(hangStarted)
			}
			<-r.Context().Done()
		default:
			http.NotFound(w, r)
		}
	})

	job, err := mgr.StartJob(StartJobRequest{
		Cmd: "long-cmd",
		Targets: []TargetRef{
			{AccountID: "acc-1", MachineID: "m_run"},
			{AccountID: "acc-1", MachineID: "m_hang"},
		},
	})
	if err != nil {
		t.Fatalf("StartJob: %v", err)
	}

	select {
	case <-hangStarted:
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for m_hang exec to start")
	}

	if err := mgr.CancelTarget(job.ID, "acc-1", "m_hang"); err != nil {
		t.Fatalf("CancelTarget: %v", err)
	}

	deadline := time.Now().Add(5 * time.Second)
	var final store.CommandJob
	for time.Now().Before(deadline) {
		final, err = st.GetCommandJob(context.Background(), job.ID)
		if err == nil && final.Status != "running" {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}

	if final.Status != "partial_failed" || final.SucceededCount != 1 {
		t.Fatalf("expected partial_failed with 1 succeeded, got %+v", final)
	}
	byVM := make(map[string]store.CommandJobTarget)
	for _, tgt := range final.Targets {
		byVM[tgt.MachineID] = tgt
	}
	if byVM["m_run"].Status != "succeeded" || byVM["m_hang"].Status != "cancelled" {
		t.Fatalf("unexpected target states: run=%+v hang=%+v", byVM["m_run"], byVM["m_hang"])
	}
}
