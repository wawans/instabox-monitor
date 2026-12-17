package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// ErrJobRunning is returned when attempting to delete an active command job.
var ErrJobRunning = errors.New("command job is still running")

const maxRetainedUnpinnedCommandJobs = 200

// CommandJob records a single or multi-VM shell command execution and its metadata.
// Sensitive inputs (env values and stdin content) are never persisted (Zero-Leak policy).
type CommandJob struct {
	ID             string             `json:"id"`
	Cmd            string             `json:"cmd"`
	Cwd            string             `json:"cwd,omitempty"`
	EnvNames       []string           `json:"envNames,omitempty"`
	HasStdin       bool               `json:"hasStdin,omitempty"`
	TimeoutSeconds int                `json:"timeoutSeconds"`
	WakeBeforeRun  bool               `json:"wakeBeforeRun"`
	Pinned         bool               `json:"pinned"`
	Status         string             `json:"status"`
	TotalTargets   int                `json:"totalTargets"`
	SucceededCount int                `json:"succeededCount"`
	FailedCount    int                `json:"failedCount"`
	SkippedCount   int                `json:"skippedCount"`
	CreatedAt      time.Time          `json:"createdAt"`
	StartedAt      time.Time          `json:"startedAt"`
	FinishedAt     *time.Time         `json:"finishedAt,omitempty"`
	Targets        []CommandJobTarget `json:"targets,omitempty"`
}

// CommandJobTarget records one VM's state and captured output within a CommandJob.
type CommandJobTarget struct {
	ID           int64      `json:"id"`
	JobID        string     `json:"jobId"`
	AccountID    string     `json:"accountId"`
	AccountName  string     `json:"accountName"`
	MachineID    string     `json:"machineId"`
	MachineName  string     `json:"machineName"`
	InitialState string     `json:"initialState"`
	Status       string     `json:"status"`
	ExitCode     *int       `json:"exitCode,omitempty"`
	TimedOut     bool       `json:"timedOut,omitempty"`
	OOMKilled    bool       `json:"oomKilled,omitempty"`
	Truncated    bool       `json:"truncated,omitempty"`
	Signal       string     `json:"signal,omitempty"`
	Stdout       string     `json:"stdout,omitempty"`
	Stderr       string     `json:"stderr,omitempty"`
	Error        string     `json:"error,omitempty"`
	StartedAt    *time.Time `json:"startedAt,omitempty"`
	FinishedAt   *time.Time `json:"finishedAt,omitempty"`
}

// SavedCommandSummary represents a deduplicated command entry for quick re-run.
type SavedCommandSummary struct {
	Cmd            string             `json:"cmd"`
	Cwd            string             `json:"cwd,omitempty"`
	EnvNames       []string           `json:"envNames,omitempty"`
	TimeoutSeconds int                `json:"timeoutSeconds"`
	WakeBeforeRun  bool               `json:"wakeBeforeRun"`
	Pinned         bool               `json:"pinned"`
	RunCount       int                `json:"runCount"`
	LatestJobID    string             `json:"latestJobId"`
	LatestStatus   string             `json:"latestStatus"`
	LastRunAt      time.Time          `json:"lastRunAt"`
	Targets        []CommandJobTarget `json:"targets"`
}

// CreateCommandJob inserts a new CommandJob and all its target rows atomically.
func (s *Store) CreateCommandJob(ctx context.Context, job CommandJob) (CommandJob, error) {
	now := time.Now().UTC()
	if job.CreatedAt.IsZero() {
		job.CreatedAt = now
	}
	if job.StartedAt.IsZero() {
		job.StartedAt = job.CreatedAt
	}
	if job.EnvNames == nil {
		job.EnvNames = []string{}
	}
	envJSON, _ := json.Marshal(job.EnvNames)

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return CommandJob{}, fmt.Errorf("begin create command job: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	_, err = tx.ExecContext(ctx, `
		INSERT INTO command_jobs (
			id, cmd, cwd, env_names_json, has_stdin, timeout_seconds, wake_before_run,
			pinned, status, total_targets, succeeded_count, failed_count, skipped_count,
			created_at, started_at, finished_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		job.ID, job.Cmd, job.Cwd, string(envJSON), boolToInt(job.HasStdin),
		job.TimeoutSeconds, boolToInt(job.WakeBeforeRun), boolToInt(job.Pinned),
		job.Status, job.TotalTargets, job.SucceededCount, job.FailedCount, job.SkippedCount,
		formatTime(job.CreatedAt), formatTime(job.StartedAt), formatNullableTime(job.FinishedAt),
	)
	if err != nil {
		return CommandJob{}, fmt.Errorf("insert command job: %w", err)
	}

	for i := range job.Targets {
		t := &job.Targets[i]
		t.JobID = job.ID
		res, err := tx.ExecContext(ctx, `
			INSERT INTO command_job_targets (
				job_id, account_id, account_name, machine_id, machine_name,
				initial_state, status, exit_code, timed_out, oom_killed, truncated,
				signal, stdout, stderr, error, started_at, finished_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			t.JobID, t.AccountID, t.AccountName, t.MachineID, t.MachineName,
			t.InitialState, t.Status, nullableInt(t.ExitCode), boolToInt(t.TimedOut),
			boolToInt(t.OOMKilled), boolToInt(t.Truncated), t.Signal,
			t.Stdout, t.Stderr, t.Error,
			formatNullableTime(t.StartedAt), formatNullableTime(t.FinishedAt),
		)
		if err != nil {
			return CommandJob{}, fmt.Errorf("insert command job target: %w", err)
		}
		if id, idErr := res.LastInsertId(); idErr == nil {
			t.ID = id
		}
	}

	// Keep retention bounded for unpinned completed jobs.
	_, _ = tx.ExecContext(ctx, `
		DELETE FROM command_jobs
		WHERE pinned = 0 AND status != 'running' AND id NOT IN (
			SELECT id FROM command_jobs
			WHERE pinned = 0 AND status != 'running'
			ORDER BY created_at DESC
			LIMIT ?
		)
	`, maxRetainedUnpinnedCommandJobs)

	if err := tx.Commit(); err != nil {
		return CommandJob{}, fmt.Errorf("commit create command job: %w", err)
	}
	return job, nil
}

// UpdateCommandJobTarget persists state and output for one VM target within a job.
func (s *Store) UpdateCommandJobTarget(ctx context.Context, t CommandJobTarget) error {
	_, err := s.db.ExecContext(ctx, `
		UPDATE command_job_targets
		SET status = ?,
			exit_code = ?,
			timed_out = ?,
			oom_killed = ?,
			truncated = ?,
			signal = ?,
			stdout = ?,
			stderr = ?,
			error = ?,
			started_at = ?,
			finished_at = ?
		WHERE job_id = ? AND account_id = ? AND machine_id = ?
	`,
		t.Status, nullableInt(t.ExitCode), boolToInt(t.TimedOut),
		boolToInt(t.OOMKilled), boolToInt(t.Truncated), t.Signal,
		t.Stdout, t.Stderr, t.Error,
		formatNullableTime(t.StartedAt), formatNullableTime(t.FinishedAt),
		t.JobID, t.AccountID, t.MachineID,
	)
	if err != nil {
		return fmt.Errorf("update command job target: %w", err)
	}
	return nil
}

// UpdateCommandJobProgress updates summary status and counters for a job.
func (s *Store) UpdateCommandJobProgress(ctx context.Context, jobID, status string, succeeded, failed, skipped int, finishedAt *time.Time) error {
	_, err := s.db.ExecContext(ctx, `
		UPDATE command_jobs
		SET status = ?,
			succeeded_count = ?,
			failed_count = ?,
			skipped_count = ?,
			finished_at = ?
		WHERE id = ?
	`, status, succeeded, failed, skipped, formatNullableTime(finishedAt), jobID)
	if err != nil {
		return fmt.Errorf("update command job progress: %w", err)
	}
	return nil
}

// GetCommandJob returns a full CommandJob including all targets and stdout/stderr output.
func (s *Store) GetCommandJob(ctx context.Context, jobID string) (CommandJob, error) {
	row := s.db.QueryRowContext(ctx, `
		SELECT id, cmd, cwd, env_names_json, has_stdin, timeout_seconds, wake_before_run,
			pinned, status, total_targets, succeeded_count, failed_count, skipped_count,
			created_at, started_at, finished_at
		FROM command_jobs
		WHERE id = ?
	`, jobID)

	job, err := scanCommandJob(row)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return CommandJob{}, ErrNotFound
		}
		return CommandJob{}, fmt.Errorf("get command job: %w", err)
	}

	targets, err := s.listTargetsForJobs(ctx, []string{job.ID}, true)
	if err != nil {
		return CommandJob{}, err
	}
	job.Targets = targets[job.ID]
	if job.Targets == nil {
		job.Targets = []CommandJobTarget{}
	}
	return job, nil
}

// ListCommandJobs returns recent command execution runs with lightweight target summaries (stdout/stderr omitted).
func (s *Store) ListCommandJobs(ctx context.Context, limit int, query string, pinnedOnly bool) ([]CommandJob, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	var conds []string
	var args []any
	if pinnedOnly {
		conds = append(conds, "pinned = 1")
	}
	q := strings.TrimSpace(query)
	if q != "" {
		like := "%" + strings.ToLower(q) + "%"
		conds = append(conds, `(LOWER(cmd) LIKE ? OR LOWER(cwd) LIKE ? OR EXISTS (
			SELECT 1 FROM command_job_targets t
			WHERE t.job_id = command_jobs.id AND (LOWER(t.machine_name) LIKE ? OR LOWER(t.account_name) LIKE ? OR LOWER(t.machine_id) LIKE ?)
		))`)
		args = append(args, like, like, like, like, like)
	}

	whereClause := ""
	if len(conds) > 0 {
		whereClause = "WHERE " + strings.Join(conds, " AND ")
	}
	args = append(args, limit)

	rows, err := s.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT id, cmd, cwd, env_names_json, has_stdin, timeout_seconds, wake_before_run,
			pinned, status, total_targets, succeeded_count, failed_count, skipped_count,
			created_at, started_at, finished_at
		FROM command_jobs
		%s
		ORDER BY created_at DESC
		LIMIT ?
	`, whereClause), args...)
	if err != nil {
		return nil, fmt.Errorf("list command jobs: %w", err)
	}
	defer rows.Close()

	var jobs []CommandJob
	var jobIDs []string
	for rows.Next() {
		job, err := scanCommandJob(rows)
		if err != nil {
			return nil, err
		}
		jobs = append(jobs, job)
		jobIDs = append(jobIDs, job.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(jobs) == 0 {
		return []CommandJob{}, nil
	}

	targetsByJob, err := s.listTargetsForJobs(ctx, jobIDs, false)
	if err != nil {
		return nil, err
	}
	for i := range jobs {
		t := targetsByJob[jobs[i].ID]
		if t == nil {
			t = []CommandJobTarget{}
		}
		jobs[i].Targets = t
	}
	return jobs, nil
}

// ListSavedCommands returns deduplicated commands grouped by (cmd, cwd), ordered by pinned then latest run.
func (s *Store) ListSavedCommands(ctx context.Context, limit int, query string) ([]SavedCommandSummary, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	q := strings.TrimSpace(query)
	whereClause := ""
	var args []any
	if q != "" {
		whereClause = "WHERE LOWER(cmd) LIKE ? OR LOWER(cwd) LIKE ?"
		like := "%" + strings.ToLower(q) + "%"
		args = append(args, like, like)
	}
	args = append(args, limit)

	rows, err := s.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT
			j.cmd,
			j.cwd,
			j.env_names_json,
			j.timeout_seconds,
			j.wake_before_run,
			agg.is_pinned,
			agg.run_count,
			j.id,
			j.status,
			j.created_at
		FROM (
			SELECT
				cmd,
				cwd,
				MAX(pinned) AS is_pinned,
				COUNT(*) AS run_count,
				MAX(created_at) AS max_created_at
			FROM command_jobs
			%s
			GROUP BY cmd, cwd
			ORDER BY is_pinned DESC, max_created_at DESC
			LIMIT ?
		) agg
		JOIN command_jobs j
			ON j.cmd = agg.cmd
			AND j.cwd = agg.cwd
			AND j.created_at = agg.max_created_at
			AND j.rowid = (
				SELECT MAX(j2.rowid)
				FROM command_jobs j2
				WHERE j2.cmd = agg.cmd AND j2.cwd = agg.cwd AND j2.created_at = agg.max_created_at
			)
		ORDER BY agg.is_pinned DESC, agg.max_created_at DESC
	`, whereClause), args...)
	if err != nil {
		return nil, fmt.Errorf("list saved commands: %w", err)
	}
	defer rows.Close()

	var items []SavedCommandSummary
	var latestIDs []string
	for rows.Next() {
		var (
			item          SavedCommandSummary
			envJSON       string
			wakeBeforeRun int
			pinned        int
			lastRunStr    string
		)
		if err := rows.Scan(
			&item.Cmd, &item.Cwd, &envJSON, &item.TimeoutSeconds,
			&wakeBeforeRun, &pinned, &item.RunCount,
			&item.LatestJobID, &item.LatestStatus, &lastRunStr,
		); err != nil {
			return nil, err
		}
		item.WakeBeforeRun = wakeBeforeRun != 0
		item.Pinned = pinned != 0
		item.LastRunAt = parseTime(lastRunStr)
		_ = json.Unmarshal([]byte(envJSON), &item.EnvNames)
		if item.EnvNames == nil {
			item.EnvNames = []string{}
		}
		items = append(items, item)
		latestIDs = append(latestIDs, item.LatestJobID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return []SavedCommandSummary{}, nil
	}

	targetsByJob, err := s.listTargetsForJobs(ctx, latestIDs, false)
	if err != nil {
		return nil, err
	}
	for i := range items {
		t := targetsByJob[items[i].LatestJobID]
		if t == nil {
			t = []CommandJobTarget{}
		}
		items[i].Targets = t
	}
	return items, nil
}

// SetCommandJobPinned pins a specific job or unpins all runs sharing the same (cmd, cwd).
func (s *Store) SetCommandJobPinned(ctx context.Context, jobID string, pinned bool) error {
	var cmd, cwd string
	err := s.db.QueryRowContext(ctx, `SELECT cmd, cwd FROM command_jobs WHERE id = ?`, jobID).Scan(&cmd, &cwd)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lookup command job for pin: %w", err)
	}
	if pinned {
		_, err = s.db.ExecContext(ctx, `UPDATE command_jobs SET pinned = 1 WHERE id = ?`, jobID)
	} else {
		_, err = s.db.ExecContext(ctx, `UPDATE command_jobs SET pinned = 0 WHERE cmd = ? AND cwd = ?`, cmd, cwd)
	}
	if err != nil {
		return fmt.Errorf("set command job pinned: %w", err)
	}
	return nil
}

// DeleteCommandJob removes a non-running command job (and cascades to its targets).
func (s *Store) DeleteCommandJob(ctx context.Context, jobID string) error {
	var status string
	err := s.db.QueryRowContext(ctx, `SELECT status FROM command_jobs WHERE id = ?`, jobID).Scan(&status)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lookup command job for delete: %w", err)
	}
	if status == "running" {
		return ErrJobRunning
	}
	if _, err := s.db.ExecContext(ctx, `DELETE FROM command_jobs WHERE id = ?`, jobID); err != nil {
		return fmt.Errorf("delete command job: %w", err)
	}
	return nil
}

// MarkInterruptedCommandJobs recovers leftover running jobs/targets after a server restart.
func (s *Store) MarkInterruptedCommandJobs(ctx context.Context) (int64, error) {
	nowStr := formatTime(time.Now().UTC())
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("begin mark interrupted jobs: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	_, err = tx.ExecContext(ctx, `
		UPDATE command_job_targets
		SET status = 'cancelled',
			error = CASE WHEN error = '' THEN 'server restarted before command completed' ELSE error END,
			finished_at = COALESCE(finished_at, ?)
		WHERE status IN ('queued', 'waking', 'running')
	`, nowStr)
	if err != nil {
		return 0, fmt.Errorf("update interrupted command targets: %w", err)
	}

	res, err := tx.ExecContext(ctx, `
		UPDATE command_jobs
		SET status = 'cancelled',
			finished_at = COALESCE(finished_at, ?)
		WHERE status = 'running'
	`, nowStr)
	if err != nil {
		return 0, fmt.Errorf("update interrupted command jobs: %w", err)
	}
	affected, _ := res.RowsAffected()

	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("commit mark interrupted jobs: %w", err)
	}
	return affected, nil
}

func (s *Store) listTargetsForJobs(ctx context.Context, jobIDs []string, includeOutput bool) (map[string][]CommandJobTarget, error) {
	out := make(map[string][]CommandJobTarget, len(jobIDs))
	if len(jobIDs) == 0 {
		return out, nil
	}
	placeholders := make([]string, len(jobIDs))
	args := make([]any, len(jobIDs))
	for i, id := range jobIDs {
		placeholders[i] = "?"
		args[i] = id
	}

	cols := `id, job_id, account_id, account_name, machine_id, machine_name,
		initial_state, status, exit_code, timed_out, oom_killed, truncated, signal,
		'' AS stdout, '' AS stderr, error, started_at, finished_at`
	if includeOutput {
		cols = `id, job_id, account_id, account_name, machine_id, machine_name,
			initial_state, status, exit_code, timed_out, oom_killed, truncated, signal,
			stdout, stderr, error, started_at, finished_at`
	}

	rows, err := s.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT %s
		FROM command_job_targets
		WHERE job_id IN (%s)
		ORDER BY id ASC
	`, cols, strings.Join(placeholders, ",")), args...)
	if err != nil {
		return nil, fmt.Errorf("list command job targets: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var (
			t          CommandJobTarget
			exitCode   sql.NullInt64
			timedOut   int
			oomKilled  int
			truncated  int
			startedAt  sql.NullString
			finishedAt sql.NullString
		)
		if err := rows.Scan(
			&t.ID, &t.JobID, &t.AccountID, &t.AccountName, &t.MachineID, &t.MachineName,
			&t.InitialState, &t.Status, &exitCode, &timedOut, &oomKilled, &truncated,
			&t.Signal, &t.Stdout, &t.Stderr, &t.Error, &startedAt, &finishedAt,
		); err != nil {
			return nil, err
		}
		if exitCode.Valid {
			v := int(exitCode.Int64)
			t.ExitCode = &v
		}
		t.TimedOut = timedOut != 0
		t.OOMKilled = oomKilled != 0
		t.Truncated = truncated != 0
		if startedAt.Valid && startedAt.String != "" {
			ts := parseTime(startedAt.String)
			t.StartedAt = &ts
		}
		if finishedAt.Valid && finishedAt.String != "" {
			ts := parseTime(finishedAt.String)
			t.FinishedAt = &ts
		}
		out[t.JobID] = append(out[t.JobID], t)
	}
	return out, rows.Err()
}

func scanCommandJob(row rowScanner) (CommandJob, error) {
	var (
		job           CommandJob
		envJSON       string
		hasStdin      int
		wakeBeforeRun int
		pinned        int
		createdAt     string
		startedAt     string
		finishedAt    sql.NullString
	)
	if err := row.Scan(
		&job.ID, &job.Cmd, &job.Cwd, &envJSON, &hasStdin, &job.TimeoutSeconds,
		&wakeBeforeRun, &pinned, &job.Status, &job.TotalTargets,
		&job.SucceededCount, &job.FailedCount, &job.SkippedCount,
		&createdAt, &startedAt, &finishedAt,
	); err != nil {
		return CommandJob{}, err
	}
	job.HasStdin = hasStdin != 0
	job.WakeBeforeRun = wakeBeforeRun != 0
	job.Pinned = pinned != 0
	job.CreatedAt = parseTime(createdAt)
	job.StartedAt = parseTime(startedAt)
	if finishedAt.Valid && finishedAt.String != "" {
		ts := parseTime(finishedAt.String)
		job.FinishedAt = &ts
	}
	_ = json.Unmarshal([]byte(envJSON), &job.EnvNames)
	if job.EnvNames == nil {
		job.EnvNames = []string{}
	}
	return job, nil
}

func formatNullableTime(t *time.Time) any {
	if t == nil || t.IsZero() {
		return nil
	}
	return formatTime(*t)
}

func nullableInt(v *int) any {
	if v == nil {
		return nil
	}
	return *v
}
