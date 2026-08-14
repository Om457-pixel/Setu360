// Package forecast turns Setu360 from descriptive to early-warning: it projects
// each trajectory forward and reports when a ULB is set to fall behind its peers.
package forecast

import (
	"fmt"
	"math"
	"sync"

	"setu360/internal/data"
	"setu360/internal/model"
	"setu360/internal/scoring"
)

// Point is one observed or projected score.
type Point struct {
	Year      int     `json:"year"`
	Score     float64 `json:"score"`
	Low       float64 `json:"low"`
	High      float64 `json:"high"`
	Projected bool    `json:"projected"`
}

// Result is a fitted trend plus its projection and verdict.
type Result struct {
	MunicipalityID string  `json:"municipalityId"`
	Municipality   string  `json:"municipality"`
	Scope          string  `json:"scope"` // "composite" or a sector code
	ScopeName      string  `json:"scopeName"`
	History        []Point `json:"history"`
	Projection     []Point `json:"projection"`
	SlopePerYear   float64 `json:"slopePerYear"`
	R2             float64 `json:"r2"`
	ResidualSD     float64 `json:"residualSd"`
	Current        float64 `json:"current"`
	Projected2028  float64 `json:"projected2028"`
	PeerMedianNow  float64 `json:"peerMedianNow"`
	PeerMedian2028 float64 `json:"peerMedian2028"`
	CrossYear      int     `json:"crossYear"`
	Verdict        string  `json:"verdict"`
	Message        string  `json:"message"`
	Method         string  `json:"method"`
}

// HorizonYears is how far ahead projections run.
const HorizonYears = 3

// Projections are pure functions of the seeded data, and the dashboard asks for
// all of them at once, so each (ULB, scope) pair is fitted once.
var (
	projMu    sync.RWMutex
	projCache = map[string]Result{}
	projMiss  = map[string]bool{}

	warnOnce sync.Once
	warnings []Result
)

// Project fits an OLS trend to a ULB's trajectory and extrapolates.
// scope == "" projects the composite; otherwise a sector code.
func Project(munID, scope string) (Result, bool) {
	key := munID + "|" + scope

	projMu.RLock()
	if r, ok := projCache[key]; ok {
		projMu.RUnlock()
		return r, true
	}
	if projMiss[key] {
		projMu.RUnlock()
		return Result{}, false
	}
	projMu.RUnlock()

	r, ok := project(munID, scope)

	projMu.Lock()
	if ok {
		projCache[key] = r
	} else {
		projMiss[key] = true
	}
	projMu.Unlock()
	return r, ok
}

func project(munID, scope string) (Result, bool) {
	m, ok := data.MunicipalityByID(munID)
	if !ok {
		return Result{}, false
	}
	years, values := seriesFor(m, scope)
	if len(years) < 3 {
		return Result{}, false
	}

	slope, intercept, r2, resid := ols(years, values)
	scopeName := "Composite development score"
	if scope != "" {
		if s, ok := data.SectorByCode(scope); ok {
			scopeName = s.Name
		}
	}

	res := Result{
		MunicipalityID: m.ID, Municipality: m.ShortName,
		Scope: scopeOrComposite(scope), ScopeName: scopeName,
		SlopePerYear: round2(slope), R2: round2(r2), ResidualSD: round2(resid),
		Current: round1(values[len(values)-1]),
		Method:  "Ordinary least squares on 2019-2025 scores; band is ±1.96 residual SD widened by projection distance.",
	}
	for i, y := range years {
		res.History = append(res.History, Point{Year: int(y), Score: round1(values[i])})
	}

	// Peer median trend, so "falling behind" means falling behind a moving bar.
	pYears, pMedians := peerMedianSeries(m, scope)
	pSlope, pIntercept, _, _ := ols(pYears, pMedians)

	last := data.LastYear
	for h := 1; h <= HorizonYears; h++ {
		y := float64(last + h)
		pred := slope*y + intercept
		width := 1.96 * resid * math.Sqrt(1+float64(h)/float64(len(years)))
		res.Projection = append(res.Projection, Point{
			Year:      int(y),
			Score:     round1(clamp(pred, 0, 100)),
			Low:       round1(clamp(pred-width, 0, 100)),
			High:      round1(clamp(pred+width, 0, 100)),
			Projected: true,
		})
		if res.CrossYear == 0 && pred < pSlope*y+pIntercept {
			nowBelow := values[len(values)-1] < pMedians[len(pMedians)-1]
			if !nowBelow {
				res.CrossYear = int(y)
			}
		}
	}
	res.Projected2028 = res.Projection[len(res.Projection)-1].Score
	res.PeerMedianNow = round1(pMedians[len(pMedians)-1])
	res.PeerMedian2028 = round1(clamp(pSlope*float64(last+HorizonYears)+pIntercept, 0, 100))

	switch {
	case res.CrossYear > 0:
		res.Verdict = "early_warning"
		res.Message = fmt.Sprintf(
			"At the current rate (%+.2f points/year), %s falls below its %s peer median in %d — peers are improving at %+.2f points/year.",
			slope, m.ShortName, m.PopTier, res.CrossYear, pSlope)
	case slope < 0:
		res.Verdict = "declining"
		res.Message = fmt.Sprintf(
			"%s is declining at %.2f points/year on %s and reaches %.1f by %d.",
			m.ShortName, math.Abs(slope), scopeName, res.Projected2028, last+HorizonYears)
	case slope < pSlope*0.75 && values[len(values)-1] < pMedians[len(pMedians)-1]:
		res.Verdict = "falling_behind"
		res.Message = fmt.Sprintf(
			"%s is improving (%+.2f/yr) but slower than its peer cohort (%+.2f/yr) from an already-below-median position — the gap widens.",
			m.ShortName, slope, pSlope)
	case slope > pSlope*1.3:
		res.Verdict = "outpacing"
		res.Message = fmt.Sprintf(
			"%s is improving at %+.2f points/year against a peer median of %+.2f — on track to reach %.1f by %d.",
			m.ShortName, slope, pSlope, res.Projected2028, last+HorizonYears)
	default:
		res.Verdict = "on_track"
		res.Message = fmt.Sprintf(
			"%s tracks its peer cohort, reaching about %.1f by %d.",
			m.ShortName, res.Projected2028, last+HorizonYears)
	}
	return res, true
}

// EarlyWarnings returns every ULB/sector pair heading for trouble.
func EarlyWarnings() []Result {
	warnOnce.Do(func() {
		out := []Result{}
		for _, m := range data.Municipalities {
			for _, sec := range data.Sectors {
				r, ok := Project(m.ID, sec.Code)
				if !ok {
					continue
				}
				if r.Verdict == "early_warning" || r.Verdict == "declining" || r.Verdict == "falling_behind" {
					out = append(out, r)
				}
			}
		}
		warnings = out
	})
	return warnings
}

func seriesFor(m model.Municipality, scope string) ([]float64, []float64) {
	years, values := []float64{}, []float64{}
	for y := data.FirstYear; y <= data.LastYear; y++ {
		years = append(years, float64(y))
		if scope == "" {
			s, _ := scoring.CompositeAt(m, y)
			values = append(values, s)
		} else {
			values = append(values, scoring.SectorScoreAt(m, scope, y))
		}
	}
	return years, values
}

func peerMedianSeries(m model.Municipality, scope string) ([]float64, []float64) {
	peers := scoring.Cohort(m)
	years, medians := []float64{}, []float64{}
	for y := data.FirstYear; y <= data.LastYear; y++ {
		vals := []float64{}
		for _, p := range peers {
			if p.ID == m.ID {
				continue
			}
			if scope == "" {
				s, _ := scoring.CompositeAt(p, y)
				vals = append(vals, s)
			} else {
				vals = append(vals, scoring.SectorScoreAt(p, scope, y))
			}
		}
		if len(vals) == 0 {
			continue
		}
		years = append(years, float64(y))
		medians = append(medians, medianOf(vals))
	}
	if len(years) == 0 { // singleton cohort: fall back to the state median
		for y := data.FirstYear; y <= data.LastYear; y++ {
			years = append(years, float64(y))
			if scope == "" {
				medians = append(medians, scoring.StateMedianComposite(y))
			} else {
				medians = append(medians, scoring.StateMedianSector(scope, y))
			}
		}
	}
	return years, medians
}

// ols returns slope, intercept, R² and residual standard deviation.
func ols(xs, ys []float64) (slope, intercept, r2, resid float64) {
	n := float64(len(xs))
	if n < 2 {
		return 0, 0, 0, 0
	}
	var sx, sy float64
	for i := range xs {
		sx += xs[i]
		sy += ys[i]
	}
	mx, my := sx/n, sy/n
	var num, den float64
	for i := range xs {
		num += (xs[i] - mx) * (ys[i] - my)
		den += (xs[i] - mx) * (xs[i] - mx)
	}
	if den == 0 {
		return 0, my, 0, 0
	}
	slope = num / den
	intercept = my - slope*mx
	var ssRes, ssTot float64
	for i := range xs {
		pred := slope*xs[i] + intercept
		ssRes += (ys[i] - pred) * (ys[i] - pred)
		ssTot += (ys[i] - my) * (ys[i] - my)
	}
	if ssTot > 0 {
		r2 = 1 - ssRes/ssTot
	}
	resid = math.Sqrt(ssRes / math.Max(1, n-2))
	return
}

func medianOf(xs []float64) float64 {
	c := append([]float64{}, xs...)
	for i := 1; i < len(c); i++ {
		for j := i; j > 0 && c[j] < c[j-1]; j-- {
			c[j], c[j-1] = c[j-1], c[j]
		}
	}
	n := len(c)
	if n == 0 {
		return 0
	}
	if n%2 == 1 {
		return c[n/2]
	}
	return (c[n/2-1] + c[n/2]) / 2
}

func scopeOrComposite(s string) string {
	if s == "" {
		return "composite"
	}
	return s
}

func clamp(v, lo, hi float64) float64 { return math.Max(lo, math.Min(hi, v)) }
func round1(v float64) float64        { return math.Round(v*10) / 10 }
func round2(v float64) float64        { return math.Round(v*100) / 100 }
