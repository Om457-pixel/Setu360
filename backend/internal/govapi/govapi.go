// Package govapi is a live connector to India's Open Government Data platform
// (data.gov.in).
//
// Design notes:
//
//   - The API key is read from the environment only. It is never logged and never
//     included in a response body.
//   - Every call is bounded by a context timeout. A hung upstream must not hang
//     a page load.
//   - Successful responses are cached in-process with a TTL, so a burst of page
//     loads produces one upstream call, not one per request.
//   - Callers are expected to fall back to the embedded dataset on error. Live
//     government endpoints go down; a demo should not.
package govapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	baseURL      = "https://api.data.gov.in/resource/"
	defaultLimit = 20
	maxLimit     = 100
	httpTimeout  = 12 * time.Second
	cacheTTL     = 15 * time.Minute
)

// resourceIDPattern guards the path segment we interpolate into the upstream
// URL. data.gov.in resource IDs are hex-and-hyphen strings; rejecting anything
// else keeps caller input from reshaping the request path.
var resourceIDPattern = regexp.MustCompile(`^[a-zA-Z0-9-]{8,64}$`)

// ErrNotConfigured is returned when no API key is present.
var ErrNotConfigured = errors.New("data.gov.in API key not configured")

// APIKey returns the configured key, if any.
func apiKey() string {
	if k := strings.TrimSpace(os.Getenv("DATA_GOV_IN_API_KEY")); k != "" {
		return k
	}
	// Accept the shorter name too, purely for convenience.
	return strings.TrimSpace(os.Getenv("DATA_GOV_KEY"))
}

// Enabled reports whether live fetching is possible.
func Enabled() bool { return apiKey() != "" }

// DefaultResource is the resource this deployment reads by default. Set
// DATA_GOV_IN_RESOURCE_ID to point at a different dataset without a code change.
func DefaultResource() string {
	return strings.TrimSpace(os.Getenv("DATA_GOV_IN_RESOURCE_ID"))
}

// flexInt tolerates data.gov.in returning counts as either JSON numbers or
// quoted strings, which it does inconsistently across resources.
type flexInt int

func (f *flexInt) UnmarshalJSON(b []byte) error {
	s := strings.Trim(string(b), `"`)
	if s == "" || s == "null" {
		*f = 0
		return nil
	}
	n, err := strconv.Atoi(s)
	if err != nil {
		// Some resources return floats; truncate rather than fail the response.
		fl, ferr := strconv.ParseFloat(s, 64)
		if ferr != nil {
			return fmt.Errorf("count field %q is not numeric", s)
		}
		n = int(fl)
	}
	*f = flexInt(n)
	return nil
}

// Field describes one column in the upstream resource.
type Field struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Type string `json:"type"`
}

// Response is the subset of the data.gov.in envelope we rely on. Records stay
// generic maps so the connector works against any resource without a bespoke
// struct per dataset.
type Response struct {
	Status  string           `json:"status"`
	Message string           `json:"message"`
	Title   string           `json:"title"`
	Desc    string           `json:"desc"`
	Source  string           `json:"source"`
	Version string           `json:"version"`
	Total   flexInt          `json:"total"`
	Count   flexInt          `json:"count"`
	Fields  []Field          `json:"field"`
	Records []map[string]any `json:"records"`
}

// Result wraps a response with provenance about how it was obtained.
type Result struct {
	ResourceID  string           `json:"resourceId"`
	Live        bool             `json:"live"`
	Cached      bool             `json:"cached"`
	FetchedAt   time.Time        `json:"fetchedAt"`
	UpstreamURL string           `json:"upstreamUrl"` // key redacted
	Title       string           `json:"title"`
	Source      string           `json:"source"`
	Total       int              `json:"total"`
	Count       int              `json:"count"`
	Fields      []Field          `json:"fields"`
	Records     []map[string]any `json:"records"`
}

type cacheEntry struct {
	res    Result
	stored time.Time
}

var (
	cacheMu sync.RWMutex
	cache   = map[string]cacheEntry{}
)

// Options control a single fetch.
type Options struct {
	ResourceID string
	Limit      int
	Offset     int
	// Filters maps a field name to an exact-match value, sent as filters[field].
	Filters map[string]string
}

func (o Options) cacheKey() string {
	parts := []string{o.ResourceID, strconv.Itoa(o.Limit), strconv.Itoa(o.Offset)}
	keys := make([]string, 0, len(o.Filters))
	for k := range o.Filters {
		keys = append(keys, k)
	}
	// Deterministic ordering so equivalent requests share a cache slot.
	for i := 0; i < len(keys); i++ {
		for j := i + 1; j < len(keys); j++ {
			if keys[j] < keys[i] {
				keys[i], keys[j] = keys[j], keys[i]
			}
		}
	}
	for _, k := range keys {
		parts = append(parts, k+"="+o.Filters[k])
	}
	return strings.Join(parts, "|")
}

// Fetch calls data.gov.in and returns the parsed result.
//
// Returns ErrNotConfigured when no key is set, so the caller can fall back to
// the embedded dataset and say so honestly rather than erroring the request.
func Fetch(ctx context.Context, opts Options) (Result, error) {
	key := apiKey()
	if key == "" {
		return Result{}, ErrNotConfigured
	}
	if opts.ResourceID == "" {
		opts.ResourceID = DefaultResource()
	}
	if opts.ResourceID == "" {
		return Result{}, errors.New("no resource id supplied and DATA_GOV_IN_RESOURCE_ID is unset")
	}
	if !resourceIDPattern.MatchString(opts.ResourceID) {
		return Result{}, fmt.Errorf("invalid resource id %q", opts.ResourceID)
	}
	if opts.Limit <= 0 {
		opts.Limit = defaultLimit
	}
	if opts.Limit > maxLimit {
		opts.Limit = maxLimit
	}
	if opts.Offset < 0 {
		opts.Offset = 0
	}

	ck := opts.cacheKey()
	cacheMu.RLock()
	if e, ok := cache[ck]; ok && time.Since(e.stored) < cacheTTL {
		cacheMu.RUnlock()
		out := e.res
		out.Cached = true
		return out, nil
	}
	cacheMu.RUnlock()

	q := url.Values{}
	q.Set("api-key", key)
	q.Set("format", "json")
	q.Set("limit", strconv.Itoa(opts.Limit))
	q.Set("offset", strconv.Itoa(opts.Offset))
	for f, v := range opts.Filters {
		q.Set("filters["+f+"]", v)
	}

	endpoint := baseURL + url.PathEscape(opts.ResourceID) + "?" + q.Encode()

	reqCtx, cancel := context.WithTimeout(ctx, httpTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, endpoint, nil)
	if err != nil {
		return Result{}, err
	}
	req.Header.Set("Accept", "application/json")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		// Wrap without the URL: it carries the API key.
		return Result{}, fmt.Errorf("data.gov.in request failed: %w", redactErr(err, key))
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return Result{}, fmt.Errorf("data.gov.in returned HTTP %d", resp.StatusCode)
	}

	var raw Response
	if err := json.NewDecoder(resp.Body).Decode(&raw); err != nil {
		return Result{}, fmt.Errorf("could not decode data.gov.in response: %w", err)
	}
	if raw.Status != "" && !strings.EqualFold(raw.Status, "ok") {
		msg := raw.Message
		if msg == "" {
			msg = raw.Status
		}
		return Result{}, fmt.Errorf("data.gov.in rejected the request: %s", msg)
	}

	out := Result{
		ResourceID: opts.ResourceID,
		Live:       true,
		FetchedAt:  time.Now().UTC(),
		// Deliberately reconstructed without the api-key parameter.
		UpstreamURL: baseURL + opts.ResourceID + "?format=json&limit=" +
			strconv.Itoa(opts.Limit) + "&offset=" + strconv.Itoa(opts.Offset),
		Title:   raw.Title,
		Source:  raw.Source,
		Total:   int(raw.Total),
		Count:   int(raw.Count),
		Fields:  raw.Fields,
		Records: raw.Records,
	}
	if out.Records == nil {
		out.Records = []map[string]any{}
	}
	if out.Fields == nil {
		out.Fields = []Field{}
	}

	cacheMu.Lock()
	cache[ck] = cacheEntry{res: out, stored: time.Now()}
	cacheMu.Unlock()

	return out, nil
}

// redactErr strips the API key from an error string, in case the transport
// included the full URL.
func redactErr(err error, key string) error {
	if key == "" {
		return err
	}
	s := err.Error()
	if strings.Contains(s, key) {
		return errors.New(strings.ReplaceAll(s, key, "[redacted]"))
	}
	return err
}

// Status describes connector configuration without leaking the key.
type Status struct {
	Configured      bool   `json:"configured"`
	DefaultResource string `json:"defaultResource"`
	KeyFingerprint  string `json:"keyFingerprint"`
	CacheEntries    int    `json:"cacheEntries"`
	CacheTTLMinutes int    `json:"cacheTtlMinutes"`
	Endpoint        string `json:"endpoint"`
}

// Describe reports connector state. The fingerprint is the key's length plus
// its last two characters: enough to confirm which key is loaded, useless to
// anyone trying to reuse it.
func Describe() Status {
	k := apiKey()
	fp := ""
	if k != "" {
		suffix := k
		if len(k) > 2 {
			suffix = k[len(k)-2:]
		}
		fp = fmt.Sprintf("len=%d ...%s", len(k), suffix)
	}
	cacheMu.RLock()
	n := len(cache)
	cacheMu.RUnlock()
	return Status{
		Configured:      k != "",
		DefaultResource: DefaultResource(),
		KeyFingerprint:  fp,
		CacheEntries:    n,
		CacheTTLMinutes: int(cacheTTL.Minutes()),
		Endpoint:        baseURL,
	}
}

// ClearCache drops cached responses. Useful for a "refresh now" action.
func ClearCache() int {
	cacheMu.Lock()
	n := len(cache)
	cache = map[string]cacheEntry{}
	cacheMu.Unlock()
	return n
}

// ---------- connectivity probing ----------

// ProbeState distinguishes *why* a live fetch is or is not possible. The UI
// needs this: "no internet" and "no API key" are different failures and must
// not be shown as the same thing.
type ProbeState string

const (
	// ProbeOnline: the upstream host answered.
	ProbeOnline ProbeState = "online"
	// ProbeOffline: the network is unreachable (DNS or dial failure).
	ProbeOffline ProbeState = "offline"
	// ProbeUnauthorised: reachable, but the key was rejected or is absent.
	ProbeUnauthorised ProbeState = "unauthorised"
	// ProbeUpstreamError: reachable and authorised, but the host errored.
	ProbeUpstreamError ProbeState = "upstream_error"
)

// Probe reports live reachability of data.gov.in.
type Probe struct {
	State      ProbeState `json:"state"`
	Reachable  bool       `json:"reachable"`
	Configured bool       `json:"configured"`
	Detail     string     `json:"detail"`
	LatencyMs  int64      `json:"latencyMs"`
	CheckedAt  time.Time  `json:"checkedAt"`
	Host       string     `json:"host"`
}

// probeTimeout is deliberately short: this runs on a page load and must not
// stall the UI while a dead network times out.
const probeTimeout = 6 * time.Second

// CheckConnectivity performs a real network call to data.gov.in and classifies
// the outcome. Nothing is cached: the whole point is to reflect the network as
// it is right now.
func CheckConnectivity(ctx context.Context) Probe {
	p := Probe{
		CheckedAt:  time.Now().UTC(),
		Host:       "api.data.gov.in",
		Configured: Enabled(),
	}

	key := apiKey()
	resource := DefaultResource()
	if resource == "" {
		// Any syntactically valid id works for a reachability test; an unknown
		// resource still proves the host answered.
		resource = "0000000000000000000000000000000000000000"
	}

	q := url.Values{}
	q.Set("format", "json")
	q.Set("limit", "1")
	if key != "" {
		q.Set("api-key", key)
	}
	endpoint := baseURL + url.PathEscape(resource) + "?" + q.Encode()

	reqCtx, cancel := context.WithTimeout(ctx, probeTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, endpoint, nil)
	if err != nil {
		p.State = ProbeUpstreamError
		p.Detail = "could not build request"
		return p
	}

	start := time.Now()
	resp, err := http.DefaultClient.Do(req)
	p.LatencyMs = time.Since(start).Milliseconds()

	if err != nil {
		// Transport-level failure: no DNS, no route, refused, or timed out.
		// This is the "internet is off" case.
		p.State = ProbeOffline
		p.Reachable = false
		p.Detail = classifyTransportError(err)
		return p
	}
	defer resp.Body.Close()

	// The host answered, so the network is up regardless of status code.
	p.Reachable = true

	switch {
	case !p.Configured:
		p.State = ProbeUnauthorised
		p.Detail = "Reached api.data.gov.in but DATA_GOV_IN_API_KEY is not set."
	case resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusUnauthorized:
		p.State = ProbeUnauthorised
		p.Detail = fmt.Sprintf("api.data.gov.in rejected the key (HTTP %d).", resp.StatusCode)
	case resp.StatusCode >= 500:
		p.State = ProbeUpstreamError
		p.Detail = fmt.Sprintf("api.data.gov.in is up but returned HTTP %d.", resp.StatusCode)
	default:
		p.State = ProbeOnline
		p.Detail = fmt.Sprintf("api.data.gov.in answered in %dms (HTTP %d).", p.LatencyMs, resp.StatusCode)
	}
	return p
}

// classifyTransportError turns a Go network error into something a non-engineer
// can act on, without leaking the key that may appear in the URL.
func classifyTransportError(err error) string {
	s := strings.ToLower(err.Error())
	switch {
	case strings.Contains(s, "no such host"),
		strings.Contains(s, "dns"),
		strings.Contains(s, "name resolution"):
		return "DNS lookup failed for api.data.gov.in — this machine has no internet connection."
	case strings.Contains(s, "deadline exceeded"), strings.Contains(s, "timeout"):
		return "Request to api.data.gov.in timed out — the network is unreachable or extremely slow."
	case strings.Contains(s, "refused"):
		return "Connection to api.data.gov.in was refused."
	case strings.Contains(s, "network is unreachable"), strings.Contains(s, "unreachable"):
		return "Network is unreachable — no route to api.data.gov.in."
	default:
		return "Could not reach api.data.gov.in — no internet connection."
	}
}
