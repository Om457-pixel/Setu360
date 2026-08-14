// Package anomaly is Setu360's anti-gaming layer. Self-reported municipal data
// is gameable, so every series is screened before it reaches a score.
package anomaly

import (
	"fmt"
	"math"
	"sort"
	"sync"

	"setu360/internal/data"
	"setu360/internal/model"
)

// Flag is one detected data-integrity concern.
type Flag struct {
	MunicipalityID string           `json:"municipalityId"`
	Municipality   string           `json:"municipality"`
	IndicatorCode  string           `json:"indicatorCode"`
	Indicator      string           `json:"indicator"`
	Sector         string           `json:"sector"`
	Unit           string           `json:"unit"`
	Year           int              `json:"year"`
	PrevValue      float64          `json:"prevValue"`
	Value          float64          `json:"value"`
	Delta          float64          `json:"delta"`
	PlausibleBand  float64          `json:"plausibleBand"`
	Ratio          float64          `json:"ratio"`
	Type           string           `json:"type"`
	Severity       string           `json:"severity"`
	Provenance     model.Provenance `json:"provenance"`
	Rationale      string           `json:"rationale"`
	Action         string           `json:"action"`
	SeededNote     string           `json:"seededNote,omitempty"`
}

// capitalIntensive indicators cannot move sharply without commissioned assets,
// so a jump here is cross-checked against actual scheme spending.
var capitalIntensive = map[string]bool{
	"san_waste_processed": true,
	"san_sewerage_cov":    true,
	"san_sewage_treated":  true,
	"inf_piped_water":     true,
	"inf_water_hours":     true,
	"hlt_beds_per_1k":     true,
}

// The screen is a pure function of the immutable seeded dataset, so it runs
// once. Before this was cached, ScanMunicipality re-screened all 475 series on
// every call — and the map endpoint calls it once per ULB.
var (
	scanOnce  sync.Once
	allFlags  []Flag
	byMunFlag map[string][]Flag
)

func warm() {
	scanOnce.Do(func() {
		allFlags = scanAll()
		byMunFlag = map[string][]Flag{}
		for _, f := range allFlags {
			byMunFlag[f.MunicipalityID] = append(byMunFlag[f.MunicipalityID], f)
		}
	})
}

// Scan screens every ULB/indicator series and returns flags, worst first.
func Scan() []Flag {
	warm()
	return allFlags
}

// ScanMunicipality returns the flags raised against a single ULB.
func ScanMunicipality(munID string) []Flag {
	warm()
	return byMunFlag[munID]
}

func scanAll() []Flag {
	st := data.Get()
	flags := []Flag{}
	for _, m := range data.Municipalities {
		for _, ind := range data.Indicators {
			series := st.Series(m.ID, ind.Code)
			if len(series) < 3 {
				continue
			}
			flags = append(flags, jumpFlags(m, ind, series)...)
			if f, ok := flatFlag(m, ind, series); ok {
				flags = append(flags, f)
			}
		}
	}
	sort.Slice(flags, func(i, j int) bool {
		if severityRank(flags[i].Severity) != severityRank(flags[j].Severity) {
			return severityRank(flags[i].Severity) > severityRank(flags[j].Severity)
		}
		return flags[i].Ratio > flags[j].Ratio
	})
	return flags
}



// jumpFlags detects year-on-year movement beyond a plausible band. The band is
// the larger of the indicator's own volatility prior and 3x the robust spread
// of that ULB's historical deltas (MAD), so a genuinely volatile series is not
// punished for being volatile.
func jumpFlags(m model.Municipality, ind model.Indicator, series []model.Observation) []Flag {
	deltas := []float64{}
	for i := 1; i < len(series); i++ {
		deltas = append(deltas, series[i].Value-series[i-1].Value)
	}
	if len(deltas) < 2 {
		return nil
	}
	robust := 1.4826 * mad(deltas)
	band := math.Max(2.2*ind.Volatility, 3*robust)

	out := []Flag{}
	for i := 1; i < len(series); i++ {
		cur, prev := series[i], series[i-1]
		delta := cur.Value - prev.Value
		if math.Abs(delta) <= band {
			continue
		}
		ratio := math.Abs(delta) / math.Max(band, 1e-6)
		f := Flag{
			MunicipalityID: m.ID, Municipality: m.ShortName,
			IndicatorCode: ind.Code, Indicator: ind.Name, Sector: ind.Sector, Unit: ind.Unit,
			Year: cur.Year, PrevValue: prev.Value, Value: cur.Value,
			Delta: round2(delta), PlausibleBand: round2(band), Ratio: round2(ratio),
			Provenance: cur.Provenance,
			Type:       "improbable_jump",
			SeededNote: data.InjectionNote(m.ID, ind.Code, cur.Year),
		}
		f.Severity = severityFor(ratio, cur.Provenance)
		f.Rationale = fmt.Sprintf(
			"%s moved %+.1f %s in one cycle. Plausible single-cycle movement for this indicator is ±%.1f %s, so this is %.1fx the expected band.",
			ind.Name, delta, ind.Unit, band, ind.Unit, ratio)
		f.Action = "Request supporting documentation before the value is used in ranking."

		if capitalIntensive[ind.Code] && delta > 0 {
			spendUp := spendChange(m.ID, ind.Sector, cur.Year)
			f.Type = "capex_outcome_mismatch"
			f.Rationale += fmt.Sprintf(
				" This indicator is capital-intensive; scheme utilisation in %s changed %+.1f%% that year.",
				ind.Sector, spendUp)
			if spendUp < 15 {
				f.Severity = "high"
				f.Action = "Physically verify commissioned capacity — the reported gain has no matching capital expenditure."
			}
		}
		if cur.Provenance == model.ProvSelfReported && prev.Provenance == model.ProvPublished {
			f.Rationale += " The jump coincides with the series switching from published audit to ULB self-reporting."
			if f.Severity == "medium" {
				f.Severity = "high"
			}
		}
		out = append(out, f)
	}
	return out
}

// flatFlag catches the opposite tell: a self-reported series filed with an
// identical value year after year, which usually means nobody measured it.
func flatFlag(m model.Municipality, ind model.Indicator, series []model.Observation) (Flag, bool) {
	if len(series) < 4 {
		return Flag{}, false
	}
	tail := series[len(series)-4:]
	selfReported := 0
	for _, o := range tail {
		if o.Provenance == model.ProvSelfReported {
			selfReported++
		}
		if math.Abs(o.Value-tail[0].Value) > 1e-9 {
			return Flag{}, false
		}
	}
	if selfReported < 2 {
		return Flag{}, false
	}
	last := tail[len(tail)-1]
	return Flag{
		MunicipalityID: m.ID, Municipality: m.ShortName,
		IndicatorCode: ind.Code, Indicator: ind.Name, Sector: ind.Sector, Unit: ind.Unit,
		Year: last.Year, PrevValue: tail[0].Value, Value: last.Value,
		Delta: 0, PlausibleBand: round2(ind.Volatility), Ratio: 1.0,
		Provenance: last.Provenance,
		Type:       "zero_variance",
		Severity:   "medium",
		Rationale: fmt.Sprintf(
			"%s has been filed as exactly %.1f %s for %d consecutive cycles. Real service metrics do not hold constant to the decimal.",
			ind.Name, last.Value, ind.Unit, len(tail)),
		Action:     "Treat as unmeasured: exclude from scoring or replace with an independent proxy.",
		SeededNote: data.InjectionNote(m.ID, ind.Code, last.Year),
	}, true
}

// spendChange returns the % change in scheme utilisation for a sector in a year.
func spendChange(munID, sector string, year int) float64 {
	cur, prev := 0.0, 0.0
	for _, f := range data.Get().SchemeFlows {
		if f.MunicipalityID != munID || f.Sector != sector {
			continue
		}
		if f.Year == year {
			cur += f.UtilisedCrore
		}
		if f.Year == year-1 {
			prev += f.UtilisedCrore
		}
	}
	if prev == 0 {
		return 0
	}
	return round1(100 * (cur - prev) / prev)
}

// Summary aggregates flags for dashboard headline numbers.
type Summary struct {
	Total          int            `json:"total"`
	High           int            `json:"high"`
	Medium         int            `json:"medium"`
	Low            int            `json:"low"`
	ByType         map[string]int `json:"byType"`
	AffectedULBs   int            `json:"affectedUlbs"`
	ScreenedSeries int            `json:"screenedSeries"`
}

// Summarise builds the headline integrity numbers.
func Summarise(flags []Flag) Summary {
	s := Summary{ByType: map[string]int{}}
	ulbs := map[string]bool{}
	for _, f := range flags {
		s.Total++
		s.ByType[f.Type]++
		ulbs[f.MunicipalityID] = true
		switch f.Severity {
		case "high":
			s.High++
		case "medium":
			s.Medium++
		default:
			s.Low++
		}
	}
	s.AffectedULBs = len(ulbs)
	s.ScreenedSeries = len(data.Municipalities) * len(data.Indicators)
	return s
}

func severityFor(ratio float64, p model.Provenance) string {
	switch {
	case ratio >= 2.2 && p == model.ProvSelfReported:
		return "high"
	case ratio >= 1.8:
		return "medium"
	default:
		return "low"
	}
}

func severityRank(s string) int {
	switch s {
	case "high":
		return 3
	case "medium":
		return 2
	default:
		return 1
	}
}

func mad(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	med := medianOf(xs)
	dev := make([]float64, len(xs))
	for i, x := range xs {
		dev[i] = math.Abs(x - med)
	}
	return medianOf(dev)
}

func medianOf(xs []float64) float64 {
	c := append([]float64{}, xs...)
	sort.Float64s(c)
	n := len(c)
	if n == 0 {
		return 0
	}
	if n%2 == 1 {
		return c[n/2]
	}
	return (c[n/2-1] + c[n/2]) / 2
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }
func round2(v float64) float64 { return math.Round(v*100) / 100 }
