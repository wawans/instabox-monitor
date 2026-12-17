package store

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestStoreAccountsSnapshotsSessionsAndEvents(t *testing.T) {
	ctx := context.Background()
	st, err := Open(t.TempDir())
	if err != nil {
		t.Fatalf("Open() error: %v", err)
	}
	defer st.Close()

	// 1. Account CRUD & duplicate detection
	acc, err := st.CreateAccount(ctx, Account{
		ID:         "acc-1",
		Slug:       "prod",
		Name:       "Prod Account",
		APIKeyEnc:  []byte("encrypted-bytes"),
		APIKeyHash: "hash-abc",
		KeyHint:    "ibk_••••1234",
		Enabled:    true,
		Source:     SourceUI,
	})
	if err != nil {
		t.Fatalf("CreateAccount error: %v", err)
	}
	if !acc.CanWrite() {
		t.Errorf("expected CanWrite() = true")
	}

	// Duplicate slug fails with ErrDuplicate
	if _, err := st.CreateAccount(ctx, Account{
		ID:         "acc-2",
		Slug:       "prod",
		Name:       "Dup",
		APIKeyEnc:  []byte("x"),
		APIKeyHash: "hash-xyz",
		KeyHint:    "ibk_••••9999",
		Enabled:    true,
	}); !errors.Is(err, ErrDuplicate) {
		t.Fatalf("expected ErrDuplicate on duplicate slug, got %v", err)
	}

	found, err := st.FindAccountByAPIKeyHash(ctx, "hash-abc")
	if err != nil || found.ID != "acc-1" {
		t.Fatalf("FindAccountByAPIKeyHash = (%+v, %v), want acc-1", found, err)
	}

	// 2. Snapshots save/load & cascade delete
	now := time.Now().UTC().Truncate(time.Millisecond)
	if err := st.SaveSnapshot(ctx, AccountSnapshot{
		AccountID:        "acc-1",
		MachinesJSON:     `[{"id":"m_1","name":"vm-1"}]`,
		PortsJSON:        `[]`,
		MetricsJSON:      `{"m_1":{"cpuUsedPct":42}}`,
		FetchedAt:        now,
		MetricsFetchedAt: &now,
	}); err != nil {
		t.Fatalf("SaveSnapshot error: %v", err)
	}
	snap, err := st.GetSnapshot(ctx, "acc-1")
	if err != nil {
		t.Fatalf("GetSnapshot error: %v", err)
	}
	if snap.MachinesJSON != `[{"id":"m_1","name":"vm-1"}]` || !snap.FetchedAt.Equal(now) {
		t.Errorf("snapshot mismatch: %+v", snap)
	}

	// 3. Sessions
	if err := st.CreateSession(ctx, Session{
		TokenHash: "tok-valid",
		Username:  "admin",
		ExpiresAt: time.Now().UTC().Add(time.Hour),
	}); err != nil {
		t.Fatalf("CreateSession error: %v", err)
	}
	if err := st.CreateSession(ctx, Session{
		TokenHash: "tok-expired",
		Username:  "admin",
		ExpiresAt: time.Now().UTC().Add(-time.Minute),
	}); err != nil {
		t.Fatalf("CreateSession expired error: %v", err)
	}
	sess, err := st.GetSession(ctx, "tok-valid")
	if err != nil || sess.Username != "admin" {
		t.Fatalf("GetSession(valid) = (%+v, %v)", sess, err)
	}
	if _, err := st.GetSession(ctx, "tok-expired"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound for expired session, got %v", err)
	}

	// 4. Activity events
	if err := st.AddActivityEvent(ctx, ActivityEvent{
		AccountID:   "acc-1",
		MachineID:   "m_1",
		MachineName: "vm-1",
		EventType:   "lifecycle",
		Detail:      "Started vm-1",
	}); err != nil {
		t.Fatalf("AddActivityEvent error: %v", err)
	}
	events, err := st.ListActivityEvents(ctx, 10)
	if err != nil || len(events) != 1 || events[0].Detail != "Started vm-1" {
		t.Fatalf("ListActivityEvents = (%+v, %v)", events, err)
	}

	// 5. Deleting account cascades to snapshots
	if err := st.DeleteAccount(ctx, "acc-1"); err != nil {
		t.Fatalf("DeleteAccount error: %v", err)
	}
	if _, err := st.GetSnapshot(ctx, "acc-1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected snapshot cascade delete, got %v", err)
	}
}

func TestStoreCommandJobsSavedCommandsAndRecovery(t *testing.T) {
	ctx := context.Background()
	st, err := Open(t.TempDir())
	if err != nil {
		t.Fatalf("Open() error: %v", err)
	}
	defer st.Close()

	now := time.Now().UTC().Truncate(time.Millisecond)
	exitZero := 0
	exitOne := 1

	// Create 2 runs of the same command (to verify deduplication in ListSavedCommands)
	_, err = st.CreateCommandJob(ctx, CommandJob{
		ID:             "job-1",
		Cmd:            "sudo apt update -y",
		Cwd:            "/data/home",
		EnvNames:       []string{"DEBIAN_FRONTEND"},
		HasStdin:       true,
		TimeoutSeconds: 180,
		WakeBeforeRun:  true,
		Status:         "completed",
		TotalTargets:   1,
		SucceededCount: 1,
		CreatedAt:      now.Add(-2 * time.Minute),
		StartedAt:      now.Add(-2 * time.Minute),
		FinishedAt:     &now,
		Targets: []CommandJobTarget{
			{
				AccountID:    "acc-1",
				AccountName:  "Prod",
				MachineID:    "m_1",
				MachineName:  "vm-1",
				InitialState: "running",
				Status:       "succeeded",
				ExitCode:     &exitZero,
				Stdout:       "All packages are up to date.\n",
			},
		},
	})
	if err != nil {
		t.Fatalf("CreateCommandJob job-1: %v", err)
	}

	_, err = st.CreateCommandJob(ctx, CommandJob{
		ID:             "job-2",
		Cmd:            "sudo apt update -y",
		Cwd:            "/data/home",
		EnvNames:       []string{"DEBIAN_FRONTEND"},
		TimeoutSeconds: 180,
		WakeBeforeRun:  false,
		Status:         "running",
		TotalTargets:   2,
		CreatedAt:      now.Add(-time.Minute),
		StartedAt:      now.Add(-time.Minute),
		Targets: []CommandJobTarget{
			{
				AccountID:    "acc-1",
				AccountName:  "Prod",
				MachineID:    "m_1",
				MachineName:  "vm-1",
				InitialState: "running",
				Status:       "running",
			},
			{
				AccountID:    "acc-2",
				AccountName:  "Dev",
				MachineID:    "m_2",
				MachineName:  "vm-2",
				InitialState: "stopped",
				Status:       "queued",
			},
		},
	})
	if err != nil {
		t.Fatalf("CreateCommandJob job-2: %v", err)
	}

	// Pin job-1, then verify ListSavedCommands deduplicates and keeps pinned status
	if err := st.SetCommandJobPinned(ctx, "job-1", true); err != nil {
		t.Fatalf("SetCommandJobPinned(true): %v", err)
	}

	saved, err := st.ListSavedCommands(ctx, 20, "apt")
	if err != nil {
		t.Fatalf("ListSavedCommands: %v", err)
	}
	if len(saved) != 1 || saved[0].RunCount != 2 || !saved[0].Pinned || saved[0].LatestJobID != "job-2" || len(saved[0].Targets) != 2 {
		t.Fatalf("unexpected ListSavedCommands result: %+v", saved)
	}

	// Unpinning latest job unpins across all matching (cmd, cwd)
	if err := st.SetCommandJobPinned(ctx, "job-2", false); err != nil {
		t.Fatalf("SetCommandJobPinned(false): %v", err)
	}
	saved, err = st.ListSavedCommands(ctx, 20, "")
	if err != nil || len(saved) != 1 || saved[0].Pinned {
		t.Fatalf("expected unpinned saved entry, got %+v (err=%v)", saved, err)
	}

	// Running job cannot be deleted
	if err := st.DeleteCommandJob(ctx, "job-2"); !errors.Is(err, ErrJobRunning) {
		t.Fatalf("expected ErrJobRunning deleting active job, got %v", err)
	}

	// Startup recovery marks active jobs/targets cancelled
	recovered, err := st.MarkInterruptedCommandJobs(ctx)
	if err != nil || recovered != 1 {
		t.Fatalf("MarkInterruptedCommandJobs = (%d, %v), want 1", recovered, err)
	}

	// Update target + progress on a new job and verify GetCommandJob output
	_, err = st.CreateCommandJob(ctx, CommandJob{
		ID:           "job-3",
		Cmd:          "df -h",
		Status:       "running",
		TotalTargets: 1,
		CreatedAt:    now,
		StartedAt:    now,
		Targets: []CommandJobTarget{
			{AccountID: "acc-1", AccountName: "Prod", MachineID: "m_1", MachineName: "vm-1", InitialState: "running", Status: "running"},
		},
	})
	if err != nil {
		t.Fatalf("CreateCommandJob job-3: %v", err)
	}
	fin := now.Add(2 * time.Second)
	if err := st.UpdateCommandJobTarget(ctx, CommandJobTarget{
		JobID:      "job-3",
		AccountID:  "acc-1",
		MachineID:  "m_1",
		Status:     "failed",
		ExitCode:   &exitOne,
		Stderr:     "permission denied\n",
		FinishedAt: &fin,
	}); err != nil {
		t.Fatalf("UpdateCommandJobTarget: %v", err)
	}
	if err := st.UpdateCommandJobProgress(ctx, "job-3", "failed", 0, 1, 0, &fin); err != nil {
		t.Fatalf("UpdateCommandJobProgress: %v", err)
	}

	got, err := st.GetCommandJob(ctx, "job-3")
	if err != nil {
		t.Fatalf("GetCommandJob: %v", err)
	}
	if got.Status != "failed" || len(got.Targets) != 1 || got.Targets[0].Stderr != "permission denied\n" || *got.Targets[0].ExitCode != 1 {
		t.Fatalf("unexpected GetCommandJob: %+v", got)
	}

	// ListCommandJobs omits stdout/stderr blobs
	runs, err := st.ListCommandJobs(ctx, 20, "", false)
	if err != nil || len(runs) != 3 {
		t.Fatalf("ListCommandJobs = (%d, %v)", len(runs), err)
	}
	if runs[0].ID != "job-3" || runs[0].Targets[0].Stderr != "" {
		t.Fatalf("expected lightweight ListCommandJobs without stderr blob, got %+v", runs[0])
	}

	if err := st.DeleteCommandJob(ctx, "job-2"); err != nil {
		t.Fatalf("DeleteCommandJob(job-2): %v", err)
	}
}
