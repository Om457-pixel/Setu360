// Package funds correlates scheme money against actual indicator movement, so
// the question stops being "who spent the most" and becomes "who converted
// spending into outcomes".
package funds

import (
	"fmt"
	"math"
	"sort"
	"sync"

	"setu360/internal/data"
	"setu360/internal/scoring"
)

// Row is one ULB / scheme pairing with its outcome conversion.
type Row struct {
	MunicipalityID  string  `json:"municipalityId"`
	Municipality    string  `json:"municipality"`
	PopTier         string  `json:"popTier"`
	Population      int     `json:"population"`
	Scheme          string  `json:"scheme"`
	Sector          string  `json:"sector"`
	SectorName      string  `json:"sectorName"`
	ReleasedCrore   float64 `json:"releasedCrore"`
	UtilisedCrore   float64 `json:"utilisedCrore"`
	UtilisationPct  float64 `json:"utilisationPct"`
	SpendPerCapita  float64 `json:"spendPerCapita"`
	ScoreStart      float64 `json:"scoreStart"`
	ScoreEnd        float64 `json:"scoreEnd"`
	ScoreDelta      float64 `json:"scoreDelta"`
	PointsPerCrore  float64 `json:"pointsPerCrorePerLakh"`
	Efficiency      float64 `json:"efficiencyIndex"` // 0-100, cohort-relative
	Classification  string  `json:"classification"`
	Recommendation  string  `json:"recommendation"`
}

// Analysis is the full fund-to-outcome view.
type Analysis struct {
	FromYear      int              `json:"fromYear"`
	ToYear        int              `json:"toYear"`
	Rows          []Row            `json:"rows"`
	BySector      []SectorCorr     `json:"bySector"`
	BestPractice  []Row            `json:"bestPractice"`
	SpendNoOutcome []Row           `json:"spendWithoutOutcome"`
	Underspending []Row            `json:"underspending"`
	Method        string           `json:"method"`
}

// SectorCorr is the cross-ULB correlation between spend and outcome movement.
type SectorCorr struct {
	Sector      string  `json:"sector"`
	SectorName  string  `json:"sectorName"`
	Pearson     float64 `json:"pearson"`
	N           int     `json:"n"`
	Reading     string  `json:"reading"`
	MedianSpend float64 `json:"medianSpendPerCapita"`
	MedianDelta float64 `json:"medianScoreDelta"`
}

// Like the anomaly screen, this is a pure function of immutable data, so it is
// computed once and indexed by ULB.
var (
	analyseOnce sync.Once
	analysis    Analysis
	byMunRows   map[string][]Row
)

// Analyse builds the full correlation view across the seeded window.
func Analyse() Analysis {
	analyseOnce.Do(func() {
		analysis = computeAnalysis()
		byMunRows = map[string][]Row{}
		for _, r := range analysis.Rows {
			byMunRows[r.MunicipalityID] = append(byMunRows[r.MunicipalityID], r)
		}
		for id := range byMunRows {
			rows := byMunRows[id]
			sort.Slice(rows, func(i, j int) bool { return rows[i].UtilisedCrore > rows[j].UtilisedCrore })
			byMunRows[id] = rows
		}
	})
	return analysis
}

func computeAnalysis() Analysis {
	from, to := data.FirstYear, data.LastYear
	st := data.Get()

	rows := []Row{}
	for _, m := range data.Municipalities {
		for scheme, sector := range data.Schemes {
			released, utilised := 0.0, 0.0
			for _, f := range st.SchemeFlows {
				if f.MunicipalityID == m.ID && f.Scheme == scheme {
					released += f.ReleasedCrore
					utilised += f.UtilisedCrore
				}
			}
			if released == 0 {
				continue
			}
			start := scoring.SectorScoreAt(m, sector, from)
			end := scoring.SectorScoreAt(m, sector, to)
			popLakh := float64(m.Population) / 100000.0
			secName := sector
			if s, ok := data.SectorByCode(sector); ok {
				secName = s.Name
			}
			r := Row{
				MunicipalityID: m.ID, Municipality: m.ShortName,
				PopTier: m.PopTier, Population: m.Population,
				Scheme: scheme, Sector: sector, SectorName: secName,
				ReleasedCrore: round1(released), UtilisedCrore: round1(utilised),
				UtilisationPct: round1(100 * utilised / released),
				SpendPerCapita: round0(utilised * 1e7 / float64(m.Population)),
				ScoreStart:     round1(start), ScoreEnd: round1(end),
				ScoreDelta: round1(end - start),
			}
			if utilised > 0 && popLakh > 0 {
				r.PointsPerCrore = round3((end - start) / (utilised / popLakh))
			}
			rows = append(rows, r)
		}
	}

	// Efficiency is scored inside a scheme so schemes of different sizes are
	// never compared head-to-head.
	bySchemeVals := map[string][]float64{}
	for _, r := range rows {
		bySchemeVals[r.Scheme] = append(bySchemeVals[r.Scheme], r.PointsPerCrore)
	}
	for i := range rows {
		rows[i].Efficiency = round1(percentileOf(rows[i].PointsPerCrore, bySchemeVals[rows[i].Scheme]))
		rows[i].Classification, rows[i].Recommendation = classify(rows[i])
	}

	a := Analysis{
		FromYear: from, ToYear: to, Rows: rows,
		Method: "Efficiency = sector score points gained per ₹1 crore utilised per lakh population, ranked within each scheme. Correlation is Pearson r across ULBs between per-capita utilisation and score movement.",
	}

	for _, sec := range data.Sectors {
		xs, ys := []float64{}, []float64{}
		for _, r := range rows {
			if r.Sector != sec.Code {
				continue
			}
			xs = append(xs, r.SpendPerCapita)
			ys = append(ys, r.ScoreDelta)
		}
		if len(xs) < 3 {
			continue
		}
		p := pearson(xs, ys)
		sc := SectorCorr{
			Sector: sec.Code, SectorName: sec.Name, Pearson: round2(p), N: len(xs),
			MedianSpend: round0(medianOf(xs)), MedianDelta: round1(medianOf(ys)),
		}
		switch {
		case p >= 0.5:
			sc.Reading = "Spending is translating into measured improvement."
		case p >= 0.15:
			sc.Reading = "Weak positive link — money helps, but delivery capacity is the binding constraint."
		case p > -0.15:
			sc.Reading = "No detectable link between money released and outcomes. Investigate delivery, not allocation."
		default:
			sc.Reading = "Inverse link: the biggest spenders are moving least. Audit priority."
		}
		a.BySector = append(a.BySector, sc)
	}

	sorted := append([]Row{}, rows...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].PointsPerCrore > sorted[j].PointsPerCrore })
	for _, r := range sorted {
		if r.Classification == "best_practice" && len(a.BestPractice) < 5 {
			a.BestPractice = append(a.BestPractice, r)
		}
	}
	rev := append([]Row{}, sorted...)
	sort.Slice(rev, func(i, j int) bool { return rev[i].PointsPerCrore < rev[j].PointsPerCrore })
	for _, r := range rev {
		if r.Classification == "spend_without_outcome" && len(a.SpendNoOutcome) < 5 {
			a.SpendNoOutcome = append(a.SpendNoOutcome, r)
		}
		if r.Classification == "underspending" && len(a.Underspending) < 5 {
			a.Underspending = append(a.Underspending, r)
		}
	}
	return a
}

func classify(r Row) (string, string) {
	switch {
	case r.UtilisationPct < 65:
		return "underspending", fmt.Sprintf(
			"Only %.0f%% of %s money released has been utilised. Unblock procurement before asking for a fresh tranche.",
			r.UtilisationPct, r.Scheme)
	case r.Efficiency >= 75 && r.ScoreDelta >= 6:
		return "best_practice", fmt.Sprintf(
			"%s converted ₹%.0f per resident into %+.1f points on %s — document and replicate this delivery model across the cohort.",
			r.Municipality, r.SpendPerCapita, r.ScoreDelta, r.SectorName)
	case r.Efficiency <= 25 && r.UtilisationPct >= 80:
		return "spend_without_outcome", fmt.Sprintf(
			"₹%.0f crore utilised under %s (₹%.0f per resident) converted into %+.1f points on %s — bottom quartile of this scheme on points gained per rupee. Commission a third-party outcome audit.",
			r.UtilisedCrore, r.Scheme, r.SpendPerCapita, r.ScoreDelta, r.SectorName)
	default:
		return "balanced", "Spending and outcomes are broadly in line with the cohort."
	}
}

// ForMunicipality returns the scheme rows for one ULB, largest spend first.
func ForMunicipality(munID string) []Row {
	Analyse()
	return byMunRows[munID]
}

// ---------- stats ----------

func pearson(xs, ys []float64) float64 {
	n := float64(len(xs))
	if n < 2 {
		return 0
	}
	mx, my := meanOf(xs), meanOf(ys)
	var num, dx, dy float64
	for i := range xs {
		num += (xs[i] - mx) * (ys[i] - my)
		dx += (xs[i] - mx) * (xs[i] - mx)
		dy += (ys[i] - my) * (ys[i] - my)
	}
	if dx == 0 || dy == 0 {
		return 0
	}
	return num / math.Sqrt(dx*dy)
}

func percentileOf(v float64, pool []float64) float64 {
	if len(pool) == 0 {
		return 50
	}
	below := 0
	for _, p := range pool {
		if v > p {
			below++
		}
	}
	return 100 * float64(below) / float64(len(pool))
}

func meanOf(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	s := 0.0
	for _, x := range xs {
		s += x
	}
	return s / float64(len(xs))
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

func round0(v float64) float64 { return math.Round(v) }
func round1(v float64) float64 { return math.Round(v*10) / 10 }
func round2(v float64) float64 { return math.Round(v*100) / 100 }
func round3(v float64) float64 { return math.Round(v*1000) / 1000 }
