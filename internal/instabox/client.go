package instabox

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

const (
	DefaultBaseURL = "https://api.instabox.sh"
	userAgent      = "instabox-monitor/1.0"
)

// Client talks to a single InstaBox account's REST API using X-API-Key authentication.
type Client struct {
	baseURL      string
	apiKey       string
	httpClient   *http.Client
	longClient   *http.Client
	streamClient *http.Client
}

// NewClient constructs a Client for an InstaBox account.
func NewClient(baseURL, apiKey string) *Client {
	base := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if base == "" {
		base = DefaultBaseURL
	}
	return &Client{
		baseURL: base,
		apiKey:  strings.TrimSpace(apiKey),
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
		longClient: &http.Client{
			Timeout: 45 * time.Second,
		},
		streamClient: &http.Client{
			Timeout: 0, // Per-request ctx controls timeout so exec streams up to 600s aren't cut.
			Transport: &http.Transport{
				DialContext: (&net.Dialer{
					Timeout:   15 * time.Second,
					KeepAlive: 30 * time.Second,
				}).DialContext,
				ResponseHeaderTimeout: 30 * time.Second,
				IdleConnTimeout:       90 * time.Second,
			},
		},
	}
}

// GetMe calls GET /v1/me.
func (c *Client) GetMe(ctx context.Context) (Me, error) {
	var out Me
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/me", nil, nil, &out)
	return out, err
}

// ListOrgs calls GET /v1/orgs.
func (c *Client) ListOrgs(ctx context.Context) ([]Org, error) {
	var out OrgList
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/orgs", nil, nil, &out)
	return out.Orgs, err
}

// GetOrg calls GET /v1/orgs/{id} to fetch full org limits and usage.
func (c *Client) GetOrg(ctx context.Context, id string) (Org, error) {
	var out Org
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/orgs/"+url.PathEscape(id), nil, nil, &out)
	return out, err
}

// GetUsage calls GET /v1/usage (optionally scoped to orgID).
func (c *Client) GetUsage(ctx context.Context, orgID string) (Usage, error) {
	path := "/v1/usage"
	if strings.TrimSpace(orgID) != "" {
		path += "?org=" + url.QueryEscape(orgID)
	}
	var out Usage
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, path, nil, nil, &out)
	return out, err
}

// ListMachines calls GET /v1/machines and transparently drains all cursor pages.
func (c *Client) ListMachines(ctx context.Context) ([]Machine, error) {
	var all []Machine
	cursor := ""
	const maxPages = 50

	for page := 0; page < maxPages; page++ {
		q := url.Values{}
		q.Set("limit", "100")
		if cursor != "" {
			q.Set("cursor", cursor)
		}
		var resp MachineList
		if err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/machines?"+q.Encode(), nil, nil, &resp); err != nil {
			return nil, err
		}
		all = append(all, resp.Machines...)
		if resp.NextCursor == nil || *resp.NextCursor == "" {
			break
		}
		cursor = *resp.NextCursor
	}
	return all, nil
}

// GetMachine calls GET /v1/machines/{id}.
func (c *Client) GetMachine(ctx context.Context, id string) (Machine, error) {
	var out Machine
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/machines/"+url.PathEscape(id), nil, nil, &out)
	return out, err
}

// NormalizeMetricsSince converts relative durations (e.g. "15m", "1h", "6h", "24h") into
// RFC 3339 UTC timestamps required by GET /v1/machines/{id}/metrics, clamping windows at
// 23h59m30s so "24h" remains inside InstaBox's 24-hour window despite clock skew or RTT.
func NormalizeMetricsSince(since string, now time.Time) (string, error) {
	trimmed := strings.TrimSpace(since)
	if trimmed == "" {
		return "", nil
	}
	if t, err := time.Parse(time.RFC3339Nano, trimmed); err == nil {
		return t.UTC().Format(time.RFC3339), nil
	}
	if dur, err := time.ParseDuration(trimmed); err == nil {
		if dur <= 0 {
			return "", fmt.Errorf("invalid since %q: duration must be positive", since)
		}
		const maxMetricsWindow = 24*time.Hour - 30*time.Second
		if dur > maxMetricsWindow {
			dur = maxMetricsWindow
		}
		return now.UTC().Add(-dur).Format(time.RFC3339), nil
	}
	return "", fmt.Errorf("invalid since %q: expected RFC 3339 timestamp or positive duration (e.g. 15m, 1h, 6h, 24h)", since)
}

// GetMachineMetrics calls GET /v1/machines/{id}/metrics?since=<rfc3339>.
func (c *Client) GetMachineMetrics(ctx context.Context, id, since string) (MachineMetrics, error) {
	resolved, err := NormalizeMetricsSince(since, time.Now().UTC())
	if err != nil {
		return MachineMetrics{}, err
	}
	path := "/v1/machines/" + url.PathEscape(id) + "/metrics"
	if resolved != "" {
		path += "?since=" + url.QueryEscape(resolved)
	}
	var out MachineMetrics
	err = c.doJSON(ctx, c.httpClient, http.MethodGet, path, nil, nil, &out)
	return out, err
}

// GetMachineDisk calls GET /v1/machines/{id}/disk.
func (c *Client) GetMachineDisk(ctx context.Context, id string) (MachineDisk, error) {
	var out MachineDisk
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/machines/"+url.PathEscape(id)+"/disk", nil, nil, &out)
	return out, err
}

// GetMachineProcesses calls GET /v1/machines/{id}/processes.
func (c *Client) GetMachineProcesses(ctx context.Context, id string) (ProcessList, error) {
	var out ProcessList
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/machines/"+url.PathEscape(id)+"/processes", nil, nil, &out)
	return out, err
}

// GetMachineLogs calls GET /v1/machines/{id}/logs with optional tail and incremental cursor after.
func (c *Client) GetMachineLogs(ctx context.Context, id string, tail int, after int64) (MachineLogs, error) {
	q := url.Values{}
	if tail > 0 {
		q.Set("tail", strconv.Itoa(tail))
	}
	if after > 0 {
		q.Set("after", strconv.FormatInt(after, 10))
	}
	path := "/v1/machines/" + url.PathEscape(id) + "/logs"
	if enc := q.Encode(); enc != "" {
		path += "?" + enc
	}
	var out MachineLogs
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, path, nil, nil, &out)
	return out, err
}

// ListPorts calls GET /v1/ports.
func (c *Client) ListPorts(ctx context.Context) (PublicPortList, error) {
	var out PublicPortList
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, "/v1/ports", nil, nil, &out)
	return out, err
}

// ListMachinePorts calls GET /v1/machines/{id}/ports.
func (c *Client) ListMachinePorts(ctx context.Context, machineID string) (PublicPortList, error) {
	var out PublicPortList
	path := fmt.Sprintf("/v1/machines/%s/ports", url.PathEscape(machineID))
	err := c.doJSON(ctx, c.httpClient, http.MethodGet, path, nil, nil, &out)
	return out, err
}

// PublishPort calls POST /v1/machines/{id}/ports to create or update a published port.
func (c *Client) PublishPort(ctx context.Context, machineID string, req PublishPortRequest) (PublicPort, error) {
	var out PublicPort
	path := fmt.Sprintf("/v1/machines/%s/ports", url.PathEscape(machineID))
	err := c.doJSON(ctx, c.httpClient, http.MethodPost, path, nil, req, &out)
	return out, err
}

// UnpublishPort calls DELETE /v1/machines/{id}/ports/{port}.
func (c *Client) UnpublishPort(ctx context.Context, machineID string, port int) error {
	path := fmt.Sprintf("/v1/machines/%s/ports/%d", url.PathEscape(machineID), port)
	return c.doJSON(ctx, c.httpClient, http.MethodDelete, path, nil, nil, nil)
}

// StartMachine calls POST /v1/machines/{id}/start with a fresh Idempotency-Key.
func (c *Client) StartMachine(ctx context.Context, id string) (Operation, error) {
	return c.lifecycleAction(ctx, id, "start", false)
}

// StopMachine calls POST /v1/machines/{id}/stop (with ?now=true when force is true).
func (c *Client) StopMachine(ctx context.Context, id string, force bool) (Operation, error) {
	return c.lifecycleAction(ctx, id, "stop", force)
}

// SuspendMachine calls POST /v1/machines/{id}/suspend with a fresh Idempotency-Key.
func (c *Client) SuspendMachine(ctx context.Context, id string) (Operation, error) {
	return c.lifecycleAction(ctx, id, "suspend", false)
}

// ResumeMachine calls POST /v1/machines/{id}/resume with a fresh Idempotency-Key.
func (c *Client) ResumeMachine(ctx context.Context, id string) (Operation, error) {
	return c.lifecycleAction(ctx, id, "resume", false)
}

func (c *Client) lifecycleAction(ctx context.Context, id, action string, force bool) (Operation, error) {
	path := "/v1/machines/" + url.PathEscape(id) + "/" + action
	if action == "stop" && force {
		path += "?now=true"
	}
	headers := map[string]string{
		"Idempotency-Key": uuid.NewString(),
	}
	var out Operation
	// Suspend takes no body or {}; sending nil body works cleanly across start/stop/suspend/resume.
	err := c.doJSON(ctx, c.httpClient, http.MethodPost, path, headers, nil, &out)
	return out, err
}

// GetOperation calls GET /v1/operations/{id}, optionally long-polling up to waitSeconds.
func (c *Client) GetOperation(ctx context.Context, opID string, waitSeconds int) (Operation, error) {
	path := "/v1/operations/" + url.PathEscape(opID)
	hc := c.httpClient
	if waitSeconds > 0 {
		path += "?wait=" + strconv.Itoa(waitSeconds)
		hc = c.longClient
	}
	var out Operation
	err := c.doJSON(ctx, hc, http.MethodGet, path, nil, nil, &out)
	return out, err
}

// ExecMachine calls POST /v1/machines/{id}/exec synchronously with keepalive enabled.
func (c *Client) ExecMachine(ctx context.Context, machineID string, execReq ExecRequest) (ExecResult, error) {
	ctx, cancel := ensureExecTimeout(ctx, execReq.TimeoutSeconds)
	defer cancel()

	bodyBytes, err := json.Marshal(execReq)
	if err != nil {
		return ExecResult{}, fmt.Errorf("marshal exec request: %w", err)
	}
	path := "/v1/machines/" + url.PathEscape(machineID) + "/exec"
	req, err := c.newRequest(ctx, http.MethodPost, path, bytes.NewReader(bodyBytes))
	if err != nil {
		return ExecResult{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Instabox-Exec-Keepalive", "1")

	resp, err := c.streamClient.Do(req)
	if err != nil {
		return ExecResult{}, fmt.Errorf("instabox POST %s: %w", path, err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20)) // stdout+stderr capped at 1 MiB each + metadata
	if err != nil {
		return ExecResult{}, fmt.Errorf("read response POST %s: %w", path, err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return ExecResult{}, parseAPIError(resp.StatusCode, resp.Header.Get("Retry-After"), raw)
	}

	// Keepalive responses may return {"error": ..., "status": N} after HTTP 200 headers went out.
	var keepaliveErr struct {
		Error  *APIError `json:"error"`
		Status int       `json:"status"`
	}
	if err := json.Unmarshal(raw, &keepaliveErr); err == nil && keepaliveErr.Error != nil {
		if keepaliveErr.Status > 0 {
			keepaliveErr.Error.StatusCode = keepaliveErr.Status
		} else if keepaliveErr.Error.StatusCode == 0 {
			keepaliveErr.Error.StatusCode = http.StatusBadGateway
		}
		return ExecResult{}, keepaliveErr.Error
	}

	var res ExecResult
	if err := json.Unmarshal(raw, &res); err != nil {
		return ExecResult{}, fmt.Errorf("decode POST %s response: %w", path, err)
	}
	return res, nil
}

// ExecMachineStream calls POST /v1/machines/{id}/exec with Accept: text/event-stream,
// invoking onChunk as stdout/stderr chunks arrive until the exit or error event.
func (c *Client) ExecMachineStream(ctx context.Context, machineID string, execReq ExecRequest, onChunk func(stream, data string)) (ExecResult, error) {
	ctx, cancel := ensureExecTimeout(ctx, execReq.TimeoutSeconds)
	defer cancel()

	bodyBytes, err := json.Marshal(execReq)
	if err != nil {
		return ExecResult{}, fmt.Errorf("marshal exec request: %w", err)
	}
	path := "/v1/machines/" + url.PathEscape(machineID) + "/exec"
	req, err := c.newRequest(ctx, http.MethodPost, path, bytes.NewReader(bodyBytes))
	if err != nil {
		return ExecResult{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "text/event-stream")

	resp, err := c.streamClient.Do(req)
	if err != nil {
		return ExecResult{}, fmt.Errorf("instabox POST %s: %w", path, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		return ExecResult{}, parseAPIError(resp.StatusCode, resp.Header.Get("Retry-After"), raw)
	}

	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	if strings.Contains(ct, "application/json") {
		raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		if err != nil {
			return ExecResult{}, fmt.Errorf("read response POST %s: %w", path, err)
		}
		var res ExecResult
		if err := json.Unmarshal(raw, &res); err != nil {
			return ExecResult{}, fmt.Errorf("decode POST %s response: %w", path, err)
		}
		if onChunk != nil {
			if res.Stdout != "" {
				onChunk("stdout", res.Stdout)
			}
			if res.Stderr != "" {
				onChunk("stderr", res.Stderr)
			}
		}
		return res, nil
	}

	return readExecSSEStream(resp.Body, onChunk)
}

func ensureExecTimeout(ctx context.Context, timeoutSeconds int) (context.Context, context.CancelFunc) {
	if _, hasDeadline := ctx.Deadline(); hasDeadline {
		return ctx, func() {}
	}
	t := timeoutSeconds
	if t <= 0 {
		t = 60
	}
	if t > 600 {
		t = 600
	}
	return context.WithTimeout(ctx, time.Duration(t+30)*time.Second)
}

func readExecSSEStream(r io.Reader, onChunk func(stream, data string)) (ExecResult, error) {
	scanner := bufio.NewScanner(r)
	scanner.Buffer(make([]byte, 64*1024), 2<<20) // 2 MiB max SSE line

	var (
		eventName string
		dataLines []string
	)

	dispatch := func() (done bool, res ExecResult, err error) {
		if eventName == "" && len(dataLines) == 0 {
			return false, ExecResult{}, nil
		}
		ev := eventName
		payload := strings.Join(dataLines, "\n")
		eventName = ""
		dataLines = nil

		switch ev {
		case "stdout", "stderr":
			var chunk ExecOutputChunk
			if uErr := json.Unmarshal([]byte(payload), &chunk); uErr == nil && chunk.Data != "" && onChunk != nil {
				onChunk(ev, chunk.Data)
			}
			return false, ExecResult{}, nil
		case "exit":
			var exitRes ExecResult
			if uErr := json.Unmarshal([]byte(payload), &exitRes); uErr != nil {
				return true, ExecResult{}, fmt.Errorf("decode exec exit event: %w", uErr)
			}
			return true, exitRes, nil
		case "error":
			return true, ExecResult{}, parseAPIError(http.StatusBadGateway, "", []byte(payload))
		default:
			return false, ExecResult{}, nil
		}
	}

	for scanner.Scan() {
		line := strings.TrimSuffix(scanner.Text(), "\r")
		if line == "" {
			if done, res, err := dispatch(); done {
				return res, err
			}
			continue
		}
		if strings.HasPrefix(line, ":") {
			continue
		}
		if strings.HasPrefix(line, "event:") {
			eventName = strings.TrimSpace(strings.TrimPrefix(line, "event:"))
		} else if strings.HasPrefix(line, "data:") {
			val := strings.TrimPrefix(line, "data:")
			val = strings.TrimPrefix(val, " ")
			dataLines = append(dataLines, val)
		}
	}

	if err := scanner.Err(); err != nil {
		return ExecResult{}, fmt.Errorf("read exec stream: %w", err)
	}
	if done, res, err := dispatch(); done {
		return res, err
	}
	return ExecResult{}, fmt.Errorf("exec stream ended unexpectedly before exit event")
}

func (c *Client) newRequest(ctx context.Context, method, path string, bodyReader io.Reader) (*http.Request, error) {
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bodyReader)
	if err != nil {
		return nil, fmt.Errorf("create request %s %s: %w", method, path, err)
	}
	req.Header.Set("X-API-Key", c.apiKey)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", userAgent)
	return req, nil
}

func (c *Client) doJSON(ctx context.Context, hc *http.Client, method, path string, extraHeaders map[string]string, body any, dest any) error {
	var bodyReader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return fmt.Errorf("marshal request body: %w", err)
		}
		bodyReader = bytes.NewReader(b)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bodyReader)
	if err != nil {
		return fmt.Errorf("create request %s %s: %w", method, path, err)
	}
	req.Header.Set("X-API-Key", c.apiKey)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", userAgent)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range extraHeaders {
		req.Header.Set(k, v)
	}

	resp, err := hc.Do(req)
	if err != nil {
		return fmt.Errorf("instabox %s %s: %w", method, path, err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20)) // 10 MiB safety cap
	if err != nil {
		return fmt.Errorf("read response %s %s: %w", method, path, err)
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return parseAPIError(resp.StatusCode, resp.Header.Get("Retry-After"), raw)
	}

	if dest == nil || len(bytes.TrimSpace(raw)) == 0 {
		return nil
	}
	if err := json.Unmarshal(raw, dest); err != nil {
		return fmt.Errorf("decode %s %s response: %w", method, path, err)
	}
	return nil
}

func parseAPIError(statusCode int, retryAfterHeader string, raw []byte) *APIError {
	apiErr := &APIError{StatusCode: statusCode}

	var wrapped errorBody
	if err := json.Unmarshal(raw, &wrapped); err == nil && wrapped.Error != nil {
		*apiErr = *wrapped.Error
		apiErr.StatusCode = statusCode
	} else {
		var flat APIError
		if err := json.Unmarshal(raw, &flat); err == nil && (flat.Code != "" || flat.Message != "") {
			*apiErr = flat
			apiErr.StatusCode = statusCode
		} else {
			msg := strings.TrimSpace(string(raw))
			if len(msg) > 300 {
				msg = msg[:300]
			}
			if msg == "" {
				msg = http.StatusText(statusCode)
			}
			apiErr.Message = msg
		}
	}

	if apiErr.RetryAfterSeconds == 0 && retryAfterHeader != "" {
		if sec, err := strconv.Atoi(strings.TrimSpace(retryAfterHeader)); err == nil && sec > 0 {
			apiErr.RetryAfterSeconds = sec
		}
	}
	return apiErr
}
