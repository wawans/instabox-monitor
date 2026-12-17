package execmgr

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"instabox-monitor/internal/instabox"
	"instabox-monitor/internal/poller"
	"instabox-monitor/internal/store"
)

const (
	defaultTimeoutSeconds  = 120
	maxTimeoutSeconds      = 600
	maxCmdBytes            = 65536
	maxCwdBytes            = 4096
	maxStdinBytes          = 1048576 // 1 MiB UTF-8 cap per InstaBox API
	maxEnvsCount           = 256
	maxBufferedStreamBytes = 2 << 20 // 2 MiB per stream per target
	maxConcurrencyPerAcc   = 4
	wakeMaxWait            = 120 * time.Second
)

var (
	// ErrInvalidRequest indicates a client validation failure (maps to HTTP 400).
	ErrInvalidRequest = errors.New("invalid command request")
	// ErrJobNotActive is returned when cancelling a job or target that is not running.
	ErrJobNotActive = errors.New("command job is not active")

	envNameRegex = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)
)

// PollerProvider abstracts the fleet poller capabilities needed by execmgr.
type PollerProvider interface {
	ClientForAccount(ctx context.Context, accountID string) (*instabox.Client, store.Account, error)
	SnapshotCopy() map[string]poller.AccountCache
	SyncNow(accountID string)
	Broker() *poller.Broker
}

// TargetRef identifies a single VM target to execute a command on.
type TargetRef struct {
	AccountID string `json:"accountId"`
	MachineID string `json:"machineId"`
}

// StartJobRequest defines the input to launch a detached single or multi-VM command execution.
type StartJobRequest struct {
	Cmd            string            `json:"cmd"`
	Cwd            string            `json:"cwd"`
	Envs           map[string]string `json:"envs"`
	Stdin          string            `json:"stdin"`
	TimeoutSeconds int               `json:"timeoutSeconds"`
	WakeBeforeRun  bool              `json:"wakeBeforeRun"`
	Targets        []TargetRef       `json:"targets"`
}

// JobStreamEvent is emitted over GET /api/commands/jobs/{jobId}/stream.
type JobStreamEvent struct {
	Event     string                  `json:"event"` // snapshot | target_status | chunk | job_status
	TargetKey string                  `json:"targetKey,omitempty"`
	Stream    string                  `json:"stream,omitempty"` // stdout | stderr
	Data      string                  `json:"data,omitempty"`
	Target    *store.CommandJobTarget `json:"target,omitempty"`
	Job       *store.CommandJob       `json:"job,omitempty"`
}

// Manager orchestrates detached single/multi-VM shell executions backed by SQLite persistence
// and in-memory live SSE streaming that survives client disconnects.
type Manager struct {
	store  *store.Store
	poller PollerProvider
	log    *slog.Logger

	rootCtx context.Context
	cancel  context.CancelFunc

	mu         sync.RWMutex
	activeJobs map[string]*activeJob
	wg         sync.WaitGroup
}

type activeTarget struct {
	data         store.CommandJobTarget
	stdoutBuf    strings.Builder
	stderrBuf    strings.Builder
	cancel       context.CancelFunc
	cancelCalled bool
}

type activeJob struct {
	mu          sync.Mutex
	job         store.CommandJob
	targets     map[string]*activeTarget
	targetOrder []string
	cancel      context.CancelFunc
	subscribers map[chan JobStreamEvent]struct{}
	closed      bool
}

// NewManager constructs an exec Manager bound to a root server context.
func NewManager(ctx context.Context, st *store.Store, pm PollerProvider, log *slog.Logger) *Manager {
	if ctx == nil {
		ctx = context.Background()
	}
	if log == nil {
		log = slog.Default()
	}
	rootCtx, cancel := context.WithCancel(ctx)
	if n, err := st.MarkInterruptedCommandJobs(rootCtx); err != nil {
		log.Warn("failed to recover interrupted command jobs", "error", err)
	} else if n > 0 {
		log.Info("marked interrupted command jobs as cancelled on startup", "count", n)
	}
	return &Manager{
		store:      st,
		poller:     pm,
		log:        log,
		rootCtx:    rootCtx,
		cancel:     cancel,
		activeJobs: make(map[string]*activeJob),
	}
}

// Stop cancels all active command jobs and waits for background goroutines to drain.
func (m *Manager) Stop() {
	m.cancel()
	m.wg.Wait()
}

// ActiveJobIDs returns the IDs of all currently executing command jobs.
func (m *Manager) ActiveJobIDs() []string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]string, 0, len(m.activeJobs))
	for id := range m.activeJobs {
		out = append(out, id)
	}
	sort.Strings(out)
	return out
}

// StartJob validates the request, persists the initial job record, and launches detached execution.
func (m *Manager) StartJob(req StartJobRequest) (store.CommandJob, error) {
	norm, envNames, err := normalizeAndValidateRequest(req)
	if err != nil {
		return store.CommandJob{}, err
	}

	accounts, err := m.store.ListAccounts(m.rootCtx)
	if err != nil {
		return store.CommandJob{}, fmt.Errorf("list accounts: %w", err)
	}
	accMap := make(map[string]store.Account, len(accounts))
	for _, a := range accounts {
		accMap[a.ID] = a
	}

	snaps := m.poller.SnapshotCopy()
	now := time.Now().UTC()
	jobID := "cmd_" + uuid.NewString()

	targets := make([]store.CommandJobTarget, 0, len(norm.Targets))
	for _, ref := range norm.Targets {
		accName := ref.AccountID
		if acc, ok := accMap[ref.AccountID]; ok {
			accName = acc.Name
		}
		vmName := ref.MachineID
		initState := "unknown"
		if snap, ok := snaps[ref.AccountID]; ok {
			for _, vm := range snap.Machines {
				if vm.ID == ref.MachineID {
					if vm.Name != "" {
						vmName = vm.Name
					}
					initState = vm.State
					break
				}
			}
		}
		targets = append(targets, store.CommandJobTarget{
			JobID:        jobID,
			AccountID:    ref.AccountID,
			AccountName:  accName,
			MachineID:    ref.MachineID,
			MachineName:  vmName,
			InitialState: initState,
			Status:       "queued",
		})
	}

	job := store.CommandJob{
		ID:             jobID,
		Cmd:            norm.Cmd,
		Cwd:            norm.Cwd,
		EnvNames:       envNames,
		HasStdin:       len(norm.Stdin) > 0,
		TimeoutSeconds: norm.TimeoutSeconds,
		WakeBeforeRun:  norm.WakeBeforeRun,
		Status:         "running",
		TotalTargets:   len(targets),
		CreatedAt:      now,
		StartedAt:      now,
		Targets:        targets,
	}

	persisted, err := m.store.CreateCommandJob(m.rootCtx, job)
	if err != nil {
		return store.CommandJob{}, err
	}

	jobCtx, jobCancel := context.WithCancel(m.rootCtx)
	aj := &activeJob{
		job:         persisted,
		targets:     make(map[string]*activeTarget, len(persisted.Targets)),
		targetOrder: make([]string, 0, len(persisted.Targets)),
		cancel:      jobCancel,
		subscribers: make(map[chan JobStreamEvent]struct{}),
	}
	for _, t := range persisted.Targets {
		key := targetKey(t.AccountID, t.MachineID)
		tCopy := t
		tCtx, tCancel := context.WithCancel(jobCtx)
		_ = tCtx // recreated per target in runJob; store cancel for immediate pre-run cancel
		aj.targets[key] = &activeTarget{
			data:   tCopy,
			cancel: tCancel,
		}
		aj.targetOrder = append(aj.targetOrder, key)
	}

	m.mu.Lock()
	m.activeJobs[jobID] = aj
	m.mu.Unlock()

	m.publishFleetBrokerEvent(persisted)

	m.wg.Add(1)
	go func() {
		defer m.wg.Done()
		m.runJob(jobCtx, aj, norm)
	}()

	return persisted, nil
}

// GetJob returns the live state (including buffered output) if running, or the persisted SQLite record.
func (m *Manager) GetJob(ctx context.Context, jobID string) (store.CommandJob, error) {
	m.mu.RLock()
	aj, ok := m.activeJobs[jobID]
	m.mu.RUnlock()
	if ok {
		return aj.snapshotJob(), nil
	}
	return m.store.GetCommandJob(ctx, jobID)
}

// SubscribeJob atomically captures a job snapshot and subscribes to live stream updates.
// If the job is already finished, ch is closed immediately after returning the persisted snapshot.
func (m *Manager) SubscribeJob(ctx context.Context, jobID string) (store.CommandJob, <-chan JobStreamEvent, func(), error) {
	m.mu.RLock()
	aj, ok := m.activeJobs[jobID]
	m.mu.RUnlock()

	if ok {
		aj.mu.Lock()
		snap := aj.snapshotJobLocked()
		if aj.closed {
			aj.mu.Unlock()
			closedCh := make(chan JobStreamEvent)
			close(closedCh)
			return snap, closedCh, func() {}, nil
		}
		ch := make(chan JobStreamEvent, 256)
		aj.subscribers[ch] = struct{}{}
		aj.mu.Unlock()

		unsub := func() {
			aj.mu.Lock()
			if _, exists := aj.subscribers[ch]; exists {
				delete(aj.subscribers, ch)
				close(ch)
			}
			aj.mu.Unlock()
		}
		return snap, ch, unsub, nil
	}

	job, err := m.store.GetCommandJob(ctx, jobID)
	if err != nil {
		return store.CommandJob{}, nil, nil, err
	}
	closedCh := make(chan JobStreamEvent)
	close(closedCh)
	return job, closedCh, func() {}, nil
}

// CancelJob cancels all remaining targets in an active command job.
func (m *Manager) CancelJob(jobID string) error {
	m.mu.RLock()
	aj, ok := m.activeJobs[jobID]
	m.mu.RUnlock()
	if !ok {
		return ErrJobNotActive
	}
	aj.mu.Lock()
	for _, at := range aj.targets {
		at.cancelCalled = true
		if at.cancel != nil {
			at.cancel()
		}
	}
	aj.cancel()
	aj.mu.Unlock()
	return nil
}

// CancelTarget cancels a single VM target within an active job without aborting other VMs.
func (m *Manager) CancelTarget(jobID, accountID, machineID string) error {
	m.mu.RLock()
	aj, ok := m.activeJobs[jobID]
	m.mu.RUnlock()
	if !ok {
		return ErrJobNotActive
	}
	key := targetKey(accountID, machineID)
	aj.mu.Lock()
	defer aj.mu.Unlock()
	at, exists := aj.targets[key]
	if !exists {
		return store.ErrNotFound
	}
	if at.data.Status != "queued" && at.data.Status != "waking" && at.data.Status != "running" {
		return ErrJobNotActive
	}
	at.cancelCalled = true
	if at.cancel != nil {
		at.cancel()
	}
	return nil
}

func (m *Manager) runJob(jobCtx context.Context, aj *activeJob, req StartJobRequest) {
	defer func() {
		if r := recover(); r != nil {
			m.log.Error("command job panic recovered", "jobId", aj.job.ID, "panic", r)
		}
	}()

	// Group targets by accountId for bounded per-account concurrency.
	byAccount := make(map[string][]string)
	aj.mu.Lock()
	for _, key := range aj.targetOrder {
		at := aj.targets[key]
		byAccount[at.data.AccountID] = append(byAccount[at.data.AccountID], key)
	}
	aj.mu.Unlock()

	var accWG sync.WaitGroup
	for accountID, keys := range byAccount {
		accountID, keys := accountID, keys
		accWG.Add(1)
		go func() {
			defer accWG.Done()
			m.runAccountTargets(jobCtx, aj, req, accountID, keys)
		}()
	}
	accWG.Wait()

	// Compute final counts and persist before removing from activeJobs.
	now := time.Now().UTC()
	var succeeded, failed, skipped, cancelled int
	aj.mu.Lock()
	for _, key := range aj.targetOrder {
		switch aj.targets[key].data.Status {
		case "succeeded":
			succeeded++
		case "skipped":
			skipped++
		case "cancelled":
			cancelled++
		default:
			failed++
		}
	}
	finalStatus := deriveFinalJobStatus(succeeded, failed, skipped, cancelled, len(aj.targetOrder))
	aj.job.Status = finalStatus
	aj.job.SucceededCount = succeeded
	aj.job.FailedCount = failed + cancelled
	aj.job.SkippedCount = skipped
	aj.job.FinishedAt = &now
	jobSummary := aj.snapshotJobMetadataLocked()
	aj.mu.Unlock()

	if err := m.store.UpdateCommandJobProgress(
		context.Background(), aj.job.ID, finalStatus, succeeded, failed+cancelled, skipped, &now,
	); err != nil {
		m.log.Warn("failed to persist command job final status", "jobId", aj.job.ID, "error", err)
	}

	_ = m.store.AddActivityEvent(context.Background(), store.ActivityEvent{
		EventType: "command_exec",
		Detail: fmt.Sprintf("Command %q finished (%s): ok=%d failed=%d skipped=%d",
			truncateDetail(req.Cmd, 80), finalStatus, succeeded, failed+cancelled, skipped),
	})

	aj.broadcastAndClose(JobStreamEvent{
		Event: "job_status",
		Job:   &jobSummary,
	})

	m.mu.Lock()
	delete(m.activeJobs, aj.job.ID)
	m.mu.Unlock()

	m.publishFleetBrokerEvent(jobSummary)
}

func (m *Manager) runAccountTargets(jobCtx context.Context, aj *activeJob, req StartJobRequest, accountID string, keys []string) {
	client, acc, cErr := m.poller.ClientForAccount(jobCtx, accountID)
	if cErr != nil {
		reason := cErr.Error()
		if errors.Is(cErr, store.ErrNotFound) {
			reason = "account not found"
		}
		for _, key := range keys {
			m.finishTargetWithError(aj, key, "failed", reason)
		}
		return
	}
	if !acc.Enabled {
		reason := "account is disabled"
		if acc.LastSyncStatus == store.StatusAutoDisabled {
			reason = "account auto-disabled (401)"
		} else if acc.LastSyncStatus == store.StatusKeyError {
			reason = "account key_error"
		}
		for _, key := range keys {
			m.finishTargetWithError(aj, key, "skipped", reason)
		}
		return
	}
	if acc.ReadOnly {
		for _, key := range keys {
			m.finishTargetWithError(aj, key, "skipped", "account is configured as read-only")
		}
		return
	}

	sem := make(chan struct{}, maxConcurrencyPerAcc)
	var vmWG sync.WaitGroup
	for _, key := range keys {
		key := key
		vmWG.Add(1)
		go func() {
			defer vmWG.Done()
			// Create cancellable target context wired to jobCtx and existing cancel handle.
			aj.mu.Lock()
			at := aj.targets[key]
			if at.cancelCalled || jobCtx.Err() != nil {
				aj.mu.Unlock()
				m.finishTargetWithError(aj, key, "cancelled", "cancelled before execution")
				return
			}
			tCtx, tCancel := context.WithCancel(jobCtx)
			oldCancel := at.cancel
			at.cancel = tCancel
			aj.mu.Unlock()
			if oldCancel != nil {
				oldCancel()
			}
			defer tCancel()

			select {
			case sem <- struct{}{}:
				defer func() { <-sem }()
			case <-tCtx.Done():
				m.finishTargetWithError(aj, key, "cancelled", "cancelled while queued")
				return
			}

			m.executeSingleTarget(tCtx, aj, key, client, acc, req)
		}()
	}
	vmWG.Wait()
}

func (m *Manager) executeSingleTarget(
	ctx context.Context,
	aj *activeJob,
	key string,
	client *instabox.Client,
	acc store.Account,
	req StartJobRequest,
) {
	aj.mu.Lock()
	at := aj.targets[key]
	machineID := at.data.MachineID
	aj.mu.Unlock()

	started := time.Now().UTC()
	m.updateTargetState(aj, key, func(t *store.CommandJobTarget) {
		t.StartedAt = &started
	})

	// Check live machine state so we handle stopped/suspended/running accurately.
	vm, err := client.GetMachine(ctx, machineID)
	if err != nil {
		if ctx.Err() != nil {
			m.finishTargetWithError(aj, key, "cancelled", "cancelled")
			return
		}
		m.finishTargetWithError(aj, key, "failed", err.Error())
		return
	}
	m.updateTargetState(aj, key, func(t *store.CommandJobTarget) {
		if vm.Name != "" {
			t.MachineName = vm.Name
		}
		t.InitialState = vm.State
	})

	if vm.State != "running" {
		switch vm.State {
		case "stopped", "suspended", "starting", "resuming":
			if !req.WakeBeforeRun {
				m.finishTargetWithError(aj, key, "skipped", fmt.Sprintf("VM is %s (enable Wake & Run to start automatically)", vm.State))
				return
			}
			m.updateTargetState(aj, key, func(t *store.CommandJobTarget) {
				t.Status = "waking"
			})
			if err := m.wakeMachineUntilRunning(ctx, client, acc.ID, vm); err != nil {
				if ctx.Err() != nil {
					m.finishTargetWithError(aj, key, "cancelled", "cancelled while waking VM")
					return
				}
				m.finishTargetWithError(aj, key, "failed", "wake failed: "+err.Error())
				return
			}
		default:
			m.finishTargetWithError(aj, key, "skipped", fmt.Sprintf("VM is in %q state and cannot execute commands", vm.State))
			return
		}
	}

	m.updateTargetState(aj, key, func(t *store.CommandJobTarget) {
		t.Status = "running"
	})

	execCtx, execCancel := context.WithTimeout(ctx, time.Duration(req.TimeoutSeconds+30)*time.Second)
	defer execCancel()

	execReq := instabox.ExecRequest{
		Cmd:            req.Cmd,
		Cwd:            req.Cwd,
		Envs:           req.Envs,
		Stdin:          req.Stdin,
		TimeoutSeconds: req.TimeoutSeconds,
	}

	res, execErr := client.ExecMachineStream(execCtx, machineID, execReq, func(stream, data string) {
		aj.appendOutputChunk(key, stream, data)
	})

	finished := time.Now().UTC()
	aj.mu.Lock()
	at = aj.targets[key]
	wasCancelled := at.cancelCalled || ctx.Err() != nil
	if execErr == nil {
		// If upstream returned non-streamed JSON, ensure buffers capture any remaining text.
		if res.Stdout != "" && at.stdoutBuf.Len() == 0 {
			appendCapped(&at.stdoutBuf, res.Stdout, &at.data.Truncated)
		}
		if res.Stderr != "" && at.stderrBuf.Len() == 0 {
			appendCapped(&at.stderrBuf, res.Stderr, &at.data.Truncated)
		}
		at.data.ExitCode = &res.ExitCode
		at.data.TimedOut = res.TimedOut
		at.data.OOMKilled = res.OOMKilled
		at.data.Truncated = at.data.Truncated || res.Truncated
		at.data.Signal = res.Signal
		if res.ExitCode == 0 && !res.TimedOut {
			at.data.Status = "succeeded"
		} else {
			at.data.Status = "failed"
			if res.TimedOut {
				at.data.Error = fmt.Sprintf("command timed out after %ds", req.TimeoutSeconds)
			} else if res.OOMKilled {
				at.data.Error = "process killed by sandbox OOM killer"
			} else if res.Signal != "" {
				at.data.Error = fmt.Sprintf("killed by signal %s (exit %d)", res.Signal, res.ExitCode)
			} else {
				at.data.Error = fmt.Sprintf("exited with code %d", res.ExitCode)
			}
		}
	} else if wasCancelled {
		at.data.Status = "cancelled"
		at.data.Error = "cancelled by user"
	} else {
		at.data.Status = "failed"
		at.data.Error = execErr.Error()
	}
	at.data.Stdout = at.stdoutBuf.String()
	at.data.Stderr = at.stderrBuf.String()
	at.data.FinishedAt = &finished
	snapshot := at.data
	aj.mu.Unlock()

	_ = m.store.UpdateCommandJobTarget(context.Background(), snapshot)
	snapshotLite := snapshot
	snapshotLite.Stdout = ""
	snapshotLite.Stderr = ""
	aj.broadcast(JobStreamEvent{
		Event:     "target_status",
		TargetKey: key,
		Target:    &snapshotLite,
	})
}

func (m *Manager) wakeMachineUntilRunning(ctx context.Context, client *instabox.Client, accountID string, vm instabox.Machine) error {
	wakeCtx, cancel := context.WithTimeout(ctx, wakeMaxWait)
	defer cancel()

	var op instabox.Operation
	var err error
	switch vm.State {
	case "stopped":
		op, err = client.StartMachine(wakeCtx, vm.ID)
	case "suspended":
		op, err = client.ResumeMachine(wakeCtx, vm.ID)
	}
	if err != nil {
		return err
	}

	if op.ID != "" {
		for wakeCtx.Err() == nil {
			latest, pollErr := client.GetOperation(wakeCtx, op.ID, 25)
			if pollErr != nil {
				return pollErr
			}
			if latest.State == "succeeded" {
				break
			}
			if latest.State == "failed" {
				if latest.Error != nil && latest.Error.Message != "" {
					return latest.Error
				}
				return fmt.Errorf("wake operation %s failed", op.ID)
			}
		}
	}

	// Verify machine state reports running (brief backoff if state lags behind op).
	for wakeCtx.Err() == nil {
		cur, getErr := client.GetMachine(wakeCtx, vm.ID)
		if getErr != nil {
			return getErr
		}
		if cur.State == "running" {
			m.poller.SyncNow(accountID)
			return nil
		}
		if cur.State == "error" {
			return fmt.Errorf("machine entered error state")
		}
		select {
		case <-wakeCtx.Done():
		case <-time.After(1 * time.Second):
		}
	}
	return wakeCtx.Err()
}

func (m *Manager) updateTargetState(aj *activeJob, key string, mutate func(*store.CommandJobTarget)) {
	aj.mu.Lock()
	at := aj.targets[key]
	mutate(&at.data)
	lite := at.data
	lite.Stdout = ""
	lite.Stderr = ""
	aj.mu.Unlock()

	aj.broadcast(JobStreamEvent{
		Event:     "target_status",
		TargetKey: key,
		Target:    &lite,
	})
}

func (m *Manager) finishTargetWithError(aj *activeJob, key, status, errMsg string) {
	now := time.Now().UTC()
	aj.mu.Lock()
	at := aj.targets[key]
	at.data.Status = status
	at.data.Error = errMsg
	at.data.Stdout = at.stdoutBuf.String()
	at.data.Stderr = at.stderrBuf.String()
	at.data.FinishedAt = &now
	full := at.data
	aj.mu.Unlock()

	_ = m.store.UpdateCommandJobTarget(context.Background(), full)
	lite := full
	lite.Stdout = ""
	lite.Stderr = ""
	aj.broadcast(JobStreamEvent{
		Event:     "target_status",
		TargetKey: key,
		Target:    &lite,
	})
}

func (aj *activeJob) appendOutputChunk(key, stream, data string) {
	if data == "" {
		return
	}
	aj.mu.Lock()
	at, ok := aj.targets[key]
	if ok {
		if stream == "stderr" {
			appendCapped(&at.stderrBuf, data, &at.data.Truncated)
		} else {
			appendCapped(&at.stdoutBuf, data, &at.data.Truncated)
		}
	}
	aj.mu.Unlock()

	aj.broadcast(JobStreamEvent{
		Event:     "chunk",
		TargetKey: key,
		Stream:    stream,
		Data:      data,
	})
}

func (aj *activeJob) broadcast(ev JobStreamEvent) {
	aj.mu.Lock()
	defer aj.mu.Unlock()
	if aj.closed {
		return
	}
	for ch := range aj.subscribers {
		select {
		case ch <- ev:
		default:
			// Slow UI stream subscriber shouldn't stall upstream execution; snapshot has full output.
		}
	}
}

func (aj *activeJob) broadcastAndClose(ev JobStreamEvent) {
	aj.mu.Lock()
	defer aj.mu.Unlock()
	if aj.closed {
		return
	}
	aj.closed = true
	for ch := range aj.subscribers {
		select {
		case ch <- ev:
		default:
		}
		close(ch)
		delete(aj.subscribers, ch)
	}
}

func (aj *activeJob) snapshotJob() store.CommandJob {
	aj.mu.Lock()
	defer aj.mu.Unlock()
	return aj.snapshotJobLocked()
}

func (aj *activeJob) snapshotJobLocked() store.CommandJob {
	job := aj.snapshotJobMetadataLocked()
	targets := make([]store.CommandJobTarget, 0, len(aj.targetOrder))
	for _, key := range aj.targetOrder {
		at := aj.targets[key]
		t := at.data
		t.Stdout = at.stdoutBuf.String()
		t.Stderr = at.stderrBuf.String()
		targets = append(targets, t)
	}
	job.Targets = targets
	return job
}

func (aj *activeJob) snapshotJobMetadataLocked() store.CommandJob {
	job := aj.job
	if aj.job.EnvNames != nil {
		job.EnvNames = append([]string(nil), aj.job.EnvNames...)
	}
	return job
}

func (m *Manager) publishFleetBrokerEvent(job store.CommandJob) {
	if broker := m.poller.Broker(); broker != nil {
		broker.Publish(poller.Event{
			Type: "command_job_updated",
			Payload: map[string]any{
				"jobId":          job.ID,
				"status":         job.Status,
				"totalTargets":   job.TotalTargets,
				"succeededCount": job.SucceededCount,
				"failedCount":    job.FailedCount,
				"skippedCount":   job.SkippedCount,
			},
		})
	}
}

func normalizeAndValidateRequest(req StartJobRequest) (StartJobRequest, []string, error) {
	cmd := strings.TrimSpace(req.Cmd)
	if cmd == "" {
		return StartJobRequest{}, nil, fmt.Errorf("%w: command must not be empty", ErrInvalidRequest)
	}
	if len(cmd) > maxCmdBytes {
		return StartJobRequest{}, nil, fmt.Errorf("%w: command exceeds 64 KiB limit", ErrInvalidRequest)
	}
	if strings.ContainsRune(cmd, '\x00') {
		return StartJobRequest{}, nil, fmt.Errorf("%w: command must not contain NUL bytes", ErrInvalidRequest)
	}

	cwd := strings.TrimSpace(req.Cwd)
	if len(cwd) > maxCwdBytes || strings.ContainsRune(cwd, '\x00') {
		return StartJobRequest{}, nil, fmt.Errorf("%w: invalid cwd", ErrInvalidRequest)
	}

	if len(req.Stdin) > maxStdinBytes {
		return StartJobRequest{}, nil, fmt.Errorf("%w: stdin exceeds 1 MiB limit", ErrInvalidRequest)
	}

	if len(req.Envs) > maxEnvsCount {
		return StartJobRequest{}, nil, fmt.Errorf("%w: too many environment variables (max %d)", ErrInvalidRequest, maxEnvsCount)
	}
	envNames := make([]string, 0, len(req.Envs))
	cleanEnvs := make(map[string]string, len(req.Envs))
	for k, v := range req.Envs {
		kTrim := strings.TrimSpace(k)
		if !envNameRegex.MatchString(kTrim) {
			return StartJobRequest{}, nil, fmt.Errorf("%w: invalid environment variable name %q", ErrInvalidRequest, k)
		}
		cleanEnvs[kTrim] = v
		envNames = append(envNames, kTrim)
	}
	sort.Strings(envNames)

	timeout := req.TimeoutSeconds
	if timeout <= 0 {
		timeout = defaultTimeoutSeconds
	}
	if timeout > maxTimeoutSeconds {
		timeout = maxTimeoutSeconds
	}

	seen := make(map[string]struct{}, len(req.Targets))
	targets := make([]TargetRef, 0, len(req.Targets))
	for _, t := range req.Targets {
		accID := strings.TrimSpace(t.AccountID)
		vmID := strings.TrimSpace(t.MachineID)
		if accID == "" || vmID == "" {
			continue
		}
		k := targetKey(accID, vmID)
		if _, dup := seen[k]; dup {
			continue
		}
		seen[k] = struct{}{}
		targets = append(targets, TargetRef{AccountID: accID, MachineID: vmID})
	}
	if len(targets) == 0 {
		return StartJobRequest{}, nil, fmt.Errorf("%w: at least one target VM is required", ErrInvalidRequest)
	}

	return StartJobRequest{
		Cmd:            cmd,
		Cwd:            cwd,
		Envs:           cleanEnvs,
		Stdin:          req.Stdin,
		TimeoutSeconds: timeout,
		WakeBeforeRun:  req.WakeBeforeRun,
		Targets:        targets,
	}, envNames, nil
}

func appendCapped(b *strings.Builder, chunk string, truncated *bool) {
	if b.Len() >= maxBufferedStreamBytes {
		*truncated = true
		return
	}
	remaining := maxBufferedStreamBytes - b.Len()
	if len(chunk) > remaining {
		b.WriteString(chunk[:remaining])
		*truncated = true
		return
	}
	b.WriteString(chunk)
}

func deriveFinalJobStatus(succeeded, failed, skipped, cancelled, total int) string {
	if total == 0 {
		return "completed"
	}
	if cancelled == total {
		return "cancelled"
	}
	if failed+cancelled == 0 {
		return "completed"
	}
	if succeeded > 0 {
		return "partial_failed"
	}
	if cancelled > 0 && failed == 0 {
		return "cancelled"
	}
	return "failed"
}

func targetKey(accountID, machineID string) string {
	return accountID + ":" + machineID
}

func truncateDetail(s string, max int) string {
	s = strings.Join(strings.Fields(s), " ")
	if len(s) <= max {
		return s
	}
	return s[:max] + "..."
}
