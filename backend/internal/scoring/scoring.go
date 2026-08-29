// Package scoring implements Setu360's explainable composite scoring.
//
// Three ideas make it different from a leaderboard:
//  1. Goalpost normalisation — every indicator maps to 0-100 against a fixed
//     reference band, so any score can be recomputed by hand.
//  2. Service-scope normalisation — a ULB is never scored on a utility it does
//     not operate; weights are renormalised over what it actually runs.
//  3. Peer-cohort standardisation — ranks are computed inside a population-tier
//     cohort, alongside the absolute score, not instead of it.
package scoring

import (
	"math"
	"sort"

	"setu360/internal/data"
	"setu360/internal/model"
)

// serviceForIndicator maps utility-operation indicators to the municipal
// service they presuppose. Indicators absent from this map apply to every ULB.
var serviceForIndicator = map[string]string{
	"san_sewerage_cov":   "sewerage",
	"san_sewage_treated": "sewerage",
	"inf_transit_trips":  "transit",
	"inf_piped_water":    "water",
	"inf_water_hours":    "water",
	"inf_nrw":            "water",
}

// IndicatorScore is one scored indicator with its explainability payload.
type IndicatorScore struct {
	Code             string           `json:"code"`
	Name             string           `json:"name"`
	Sector           string           `json:"sector"`
	Unit             string           `json:"unit"`
	Direction        model.Direction  `json:"direction"`
	Source           string           `json:"source"`
	RawValue         float64          `json:"rawValue"`
	Score            float64          `json:"score"`
	Weight           float64          `json:"weight"`        // renormalised within sector
	GlobalWeight     float64          `json:"globalWeight"`  // share of the composite
	PointsLost       float64          `json:"pointsLost"`    // composite points forgone
	GapSharePct      float64          `json:"gapSharePct"`   // share of total composite gap
	Provenance       model.Provenance `json:"provenance"`
	ProxySource      string           `json:"proxySource,omitempty"`
	CohortMedianRaw  float64          `json:"cohortMedianRaw"`
	CohortPercentile float64          `json:"cohortPercentile"`
	YoYDelta         float64          `json:"yoyDelta"`
	// Goalposts travel with the score so a client can recompute normalisation
	// itself — the scenario planner reproduces the maths instead of guessing.
	WorstRef  float64 `json:"worstRef"`
	TargetRef float64 `json:"targetRef"`
	// Volatility is the plausible single-cycle movement in raw units. The
	// anomaly screen flags anything beyond it, so plans should respect it.
	Volatility float64 `json:"volatility"`
	Applicable bool    `json:"applicable"`
}

// SectorScore aggregates indicators into a vertical.
type SectorScore struct {
	Code           string           `json:"code"`
	Name           string           `json:"name"`
	Color          string           `json:"color"`
	Score          float64          `json:"score"`
	PeerScore      float64          `json:"peerScore"` // cohort-standardised, mean 50 / sd 15
	Weight         float64          `json:"weight"`
	CohortRank     int              `json:"cohortRank"`
	CohortSize     int              `json:"cohortSize"`
	StateRank      int              `json:"stateRank"`
	StateTotal     int              `json:"stateTotal"`
	CohortMedian   float64          `json:"cohortMedian"`
	StateMedian    float64          `json:"stateMedian"`
	YoYDelta       float64          `json:"yoyDelta"`
	PointsLost     float64          `json:"pointsLost"`
	GapSharePct    float64          `json:"gapSharePct"`
	Indicators     []IndicatorScore `json:"indicators"`
	ExcludedCount  int              `json:"excludedCount"`
	ExcludedReason []string         `json:"excludedReason"`
}

// CohortInfo describes the peer group a ULB was judged against.
type CohortInfo struct {
	Key             string   `json:"key"`
	PopTier         string   `json:"popTier"`
	Size            int      `json:"size"`
	Members         []string `json:"members"`
	MedianPopulation int     `json:"medianPopulation"`
	MedianPerCapita float64  `json:"medianPerCapitaBudget"`
	Rationale       string   `json:"rationale"`
}

// DataQuality summarises the provenance mix behind a score.
//
// Corroborated is the number that actually matters to a reader: values either
// transcribed from a published index or independently cross-checked against a
// sensor, satellite or citizen signal. Published alone is misleading in a
// current year, because the newest cycle is always self-reported until the
// official index catches up.
type DataQuality struct {
	Total             int     `json:"total"`
	Published         int     `json:"published"`
	SelfReported      int     `json:"selfReported"`
	Modelled          int     `json:"modelled"`
	Proxy             int     `json:"proxy"`
	Corroborated      int     `json:"corroborated"`
	PublishedShare    float64 `json:"publishedShare"`
	CorroboratedShare float64 `json:"corroboratedShare"`
}

// Assessment is the full explainable scorecard for one ULB in one year.
type Assessment struct {
	Municipality    model.Municipality `json:"municipality"`
	Year            int                `json:"year"`
	Composite       float64            `json:"composite"`
	Uncertainty     float64            `json:"uncertainty"`
	CILow           float64            `json:"ciLow"`
	CIHigh          float64            `json:"ciHigh"`
	Confidence      string             `json:"confidence"`
	PeerScore       float64            `json:"peerScore"`
	StateRank       int                `json:"stateRank"`
	StateTotal      int                `json:"stateTotal"`
	CohortRank      int                `json:"cohortRank"`
	CohortSize      int                `json:"cohortSize"`
	Cohort          CohortInfo         `json:"cohort"`
	Sectors         []SectorScore      `json:"sectors"`
	TopGaps         []IndicatorScore   `json:"topGaps"`
	TopStrengths    []IndicatorScore   `json:"topStrengths"`
	MaskedProblems  []IndicatorScore   `json:"maskedProblems"`
	DataQuality     DataQuality        `json:"dataQuality"`
	Trajectory      []YearScore        `json:"trajectory"`
	ScopeExclusions []string           `json:"scopeExclusions"`
}

// YearScore is one point on a composite trajectory.
type YearScore struct {
	Year  int     `json:"year"`
	Score float64 `json:"score"`
}

// ---------- scope + weights ----------

// ApplicableIndicators returns the indicators a ULB can legitimately be scored
// on, with weights renormalised inside each sector. Served from the warm cache.
func ApplicableIndicators(m model.Municipality) map[string]float64 {
	return caches().indicatorWeights[m.ID]
}

// sectorWeights renormalises sector weights over the sectors a ULB has data for.
func sectorWeights(m model.Municipality) map[string]float64 {
	return caches().sectorWeights[m.ID]
}

// ---------- core scoring ----------

// SectorScoreAt returns the 0-100 sector score for a ULB in a year.
func SectorScoreAt(m model.Municipality, sector string, year int) float64 {
	return caches().sectorScores[scoreKey(m.ID, sector, year)]
}

// CompositeAt returns the composite score and its provenance-weighted
// uncertainty band for a ULB in a year.
func CompositeAt(m model.Municipality, year int) (float64, float64) {
	v := caches().composites[compositeKey(m.ID, year)]
	return v.Score, v.Band
}

// Trajectory returns the composite score for every seeded year.
func Trajectory(m model.Municipality) []YearScore {
	out := []YearScore{}
	for y := data.FirstYear; y <= data.LastYear; y++ {
		s, _ := CompositeAt(m, y)
		out = append(out, YearScore{Year: y, Score: s})
	}
	return out
}

// ---------- cohorts ----------

// Cohort returns the peer group: same population tier, same state.
func Cohort(m model.Municipality) []model.Municipality {
	return caches().cohorts[m.ID]
}

func cohortInfo(m model.Municipality) CohortInfo {
	peers := Cohort(m)
	names := []string{}
	pops := []float64{}
	pcs := []float64{}
	for _, p := range peers {
		names = append(names, p.ShortName)
		pops = append(pops, float64(p.Population))
		pcs = append(pcs, p.PerCapitaBudget())
	}
	return CohortInfo{
		Key:              m.State + " / " + m.PopTier,
		PopTier:          m.PopTier,
		Size:             len(peers),
		Members:          names,
		MedianPopulation: int(median(pops)),
		MedianPerCapita:  round1(median(pcs)),
		Rationale:        "Ranked against ULBs in the same population tier and state, and scored only on services this ULB actually operates.",
	}
}

// ---------- assessment ----------

// Assess builds the full explainable scorecard.
func Assess(munID string, year int) (Assessment, bool) {
	m, ok := data.MunicipalityByID(munID)
	if !ok {
		return Assessment{}, false
	}
	st := data.Get()
	iw := ApplicableIndicators(m)
	sw := sectorWeights(m)
	composite, band := CompositeAt(m, year)

	a := Assessment{
		Municipality: m,
		Year:         year,
		Composite:    composite,
		Uncertainty:  band,
		CILow:        round1(math.Max(0, composite-band)),
		CIHigh:       round1(math.Min(100, composite+band)),
		Cohort:       cohortInfo(m),
		Trajectory:   Trajectory(m),
	}
	switch {
	case band < 2.5:
		a.Confidence = "High"
	case band < 4.0:
		a.Confidence = "Medium"
	default:
		a.Confidence = "Low"
	}

	peers := Cohort(m)
	all := data.Municipalities
	a.CohortSize = len(peers)
	a.StateTotal = len(all)
	a.CohortRank = rankOf(m, peers, year, "")
	a.StateRank = rankOf(m, all, year, "")
	a.PeerScore = round1(standardise(composite, compositeScores(peers, year)))

	allGaps := []IndicatorScore{}
	totalPointsLost := 0.0

	for _, sec := range data.Sectors {
		secWeight, applicable := sw[sec.Code]
		if !applicable {
			continue
		}
		ss := SectorScore{
			Code: sec.Code, Name: sec.Name, Color: sec.Color,
			Weight:     round3(secWeight),
			Score:      round1(SectorScoreAt(m, sec.Code, year)),
			CohortSize: len(peers), StateTotal: len(all),
			CohortRank: rankOf(m, peers, year, sec.Code),
			StateRank:  rankOf(m, all, year, sec.Code),
		}
		ss.CohortMedian = round1(median(sectorScores(peers, sec.Code, year)))
		ss.StateMedian = round1(median(sectorScores(all, sec.Code, year)))
		ss.PeerScore = round1(standardise(ss.Score, sectorScores(peers, sec.Code, year)))
		if year > data.FirstYear {
			ss.YoYDelta = round1(ss.Score - SectorScoreAt(m, sec.Code, year-1))
		}

		for _, ind := range data.IndicatorsBySector(sec.Code) {
			w, applicable := iw[ind.Code]
			if !applicable {
				ss.ExcludedCount++
				ss.ExcludedReason = append(ss.ExcludedReason,
					ind.Name+" — ULB does not operate "+serviceForIndicator[ind.Code])
				continue
			}
			obs, ok := st.Value(m.ID, ind.Code, year)
			if !ok {
				continue
			}
			score := data.Goalpost(ind, obs.Value)
			globalW := w * secWeight
			pointsLost := (100 - score) * globalW
			totalPointsLost += pointsLost

			is := IndicatorScore{
				Code: ind.Code, Name: ind.Name, Sector: sec.Code, Unit: ind.Unit,
				Direction: ind.Direction, Source: ind.Source,
				RawValue: obs.Value, Score: round1(score),
				Weight: round3(w), GlobalWeight: round3(globalW),
				PointsLost: round1(pointsLost), Provenance: obs.Provenance,
				WorstRef: ind.WorstRef, TargetRef: ind.TargetRef,
				Volatility: ind.Volatility, Applicable: true,
				ProxySource: data.ProxySources(m.ID, ind.Code),
			}
			is.CohortMedianRaw = round2(median(rawValues(peers, ind.Code, year)))
			is.CohortPercentile = round1(percentile(obs.Value, rawValues(peers, ind.Code, year), ind.Direction))
			if prev, ok := st.Value(m.ID, ind.Code, year-1); ok {
				is.YoYDelta = round2(obs.Value - prev.Value)
			}
			ss.Indicators = append(ss.Indicators, is)
			ss.PointsLost = round1(ss.PointsLost + pointsLost)
			allGaps = append(allGaps, is)
		}
		sort.Slice(ss.Indicators, func(i, j int) bool {
			return ss.Indicators[i].PointsLost > ss.Indicators[j].PointsLost
		})
		a.Sectors = append(a.Sectors, ss)
		a.ScopeExclusions = append(a.ScopeExclusions, ss.ExcludedReason...)
	}

	// Attribute the composite gap. This is the sentence officials act on:
	// "62/100 — driven 40% by waste processing, 35% by sewerage..."
	for i := range allGaps {
		if totalPointsLost > 0 {
			allGaps[i].GapSharePct = round1(100 * allGaps[i].PointsLost / totalPointsLost)
		}
	}
	for si := range a.Sectors {
		if totalPointsLost > 0 {
			a.Sectors[si].GapSharePct = round1(100 * a.Sectors[si].PointsLost / totalPointsLost)
		}
		for ii := range a.Sectors[si].Indicators {
			for _, g := range allGaps {
				if g.Code == a.Sectors[si].Indicators[ii].Code {
					a.Sectors[si].Indicators[ii].GapSharePct = g.GapSharePct
				}
			}
		}
	}

	sort.Slice(allGaps, func(i, j int) bool { return allGaps[i].PointsLost > allGaps[j].PointsLost })
	a.TopGaps = head(allGaps, 5)

	strengths := append([]IndicatorScore{}, allGaps...)
	sort.Slice(strengths, func(i, j int) bool { return strengths[i].Score > strengths[j].Score })
	a.TopStrengths = head(strengths, 4)

	// Masked problems: indicators in the bottom quartile of their cohort inside
	// a ULB whose overall composite is above the state median.
	stateMedian := median(compositeScores(all, year))
	if composite >= stateMedian {
		masked := []IndicatorScore{}
		for _, g := range allGaps {
			if g.CohortPercentile <= 30 && g.Score < 55 {
				masked = append(masked, g)
			}
		}
		sort.Slice(masked, func(i, j int) bool { return masked[i].CohortPercentile < masked[j].CohortPercentile })
		a.MaskedProblems = head(masked, 3)
	}

	a.DataQuality = dataQuality(m, year)
	return a, true
}

func dataQuality(m model.Municipality, year int) DataQuality {
	st := data.Get()
	iw := ApplicableIndicators(m)
	dq := DataQuality{}
	for code := range iw {
		obs, ok := st.Value(m.ID, code, year)
		if !ok {
			continue
		}
		dq.Total++
		switch obs.Provenance {
		case model.ProvPublished:
			dq.Published++
		case model.ProvSelfReported:
			dq.SelfReported++
		case model.ProvProxy:
			dq.Proxy++
		default:
			dq.Modelled++
		}
	}
	dq.Corroborated = dq.Published + dq.Proxy
	if dq.Total > 0 {
		dq.PublishedShare = round1(100 * float64(dq.Published) / float64(dq.Total))
		dq.CorroboratedShare = round1(100 * float64(dq.Corroborated) / float64(dq.Total))
	}
	return dq
}

// DataQualityWindow aggregates the provenance mix across every seeded year, not
// just one cycle. This is the honest headline for the dataset as a whole.
func DataQualityWindow() DataQuality {
	dq := DataQuality{}
	for _, m := range data.Municipalities {
		for y := data.FirstYear; y <= data.LastYear; y++ {
			d := dataQuality(m, y)
			dq.Total += d.Total
			dq.Published += d.Published
			dq.SelfReported += d.SelfReported
			dq.Modelled += d.Modelled
			dq.Proxy += d.Proxy
		}
	}
	dq.Corroborated = dq.Published + dq.Proxy
	if dq.Total > 0 {
		dq.PublishedShare = round1(100 * float64(dq.Published) / float64(dq.Total))
		dq.CorroboratedShare = round1(100 * float64(dq.Corroborated) / float64(dq.Total))
	}
	return dq
}

// ---------- leaderboard ----------

// LeaderboardRow is one line of a ranking table.
type LeaderboardRow struct {
	Rank        int                `json:"rank"`
	CohortRank  int                `json:"cohortRank"`
	Municipality model.Municipality `json:"municipality"`
	Score       float64            `json:"score"`
	PeerScore   float64            `json:"peerScore"`
	Uncertainty float64            `json:"uncertainty"`
	YoYDelta    float64            `json:"yoyDelta"`
	Sectors     map[string]float64 `json:"sectors"`
	Flags       int                `json:"flags"`
}

// Leaderboard ranks ULBs, optionally filtered to one cohort and scored on one
// sector. cohort == "" means state-wide.
func Leaderboard(year int, sector, popTier string) []LeaderboardRow {
	pool := []model.Municipality{}
	for _, m := range data.Municipalities {
		if popTier != "" && m.PopTier != popTier {
			continue
		}
		pool = append(pool, m)
	}
	rows := []LeaderboardRow{}
	for _, m := range pool {
		var score, band float64
		if sector == "" {
			score, band = CompositeAt(m, year)
		} else {
			score = round1(SectorScoreAt(m, sector, year))
			_, band = CompositeAt(m, year)
		}
		row := LeaderboardRow{Municipality: m, Score: score, Uncertainty: band, Sectors: map[string]float64{}}
		for _, sec := range data.Sectors {
			if _, ok := sectorWeights(m)[sec.Code]; ok {
				row.Sectors[sec.Code] = round1(SectorScoreAt(m, sec.Code, year))
			}
		}
		if year > data.FirstYear {
			var prev float64
			if sector == "" {
				prev, _ = CompositeAt(m, year-1)
			} else {
				prev = SectorScoreAt(m, sector, year-1)
			}
			row.YoYDelta = round1(score - prev)
		}
		peers := Cohort(m)
		if sector == "" {
			row.PeerScore = round1(standardise(score, compositeScores(peers, year)))
		} else {
			row.PeerScore = round1(standardise(score, sectorScores(peers, sector, year)))
		}
		row.CohortRank = rankOf(m, peers, year, sector)
		rows = append(rows, row)
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].Score > rows[j].Score })
	for i := range rows {
		rows[i].Rank = i + 1
	}
	return rows
}

// ---------- statistics helpers ----------

func compositeScores(ms []model.Municipality, year int) []float64 {
	out := make([]float64, 0, len(ms))
	for _, m := range ms {
		s, _ := CompositeAt(m, year)
		out = append(out, s)
	}
	return out
}

func sectorScores(ms []model.Municipality, sector string, year int) []float64 {
	out := []float64{}
	for _, m := range ms {
		if _, ok := sectorWeights(m)[sector]; !ok {
			continue
		}
		out = append(out, SectorScoreAt(m, sector, year))
	}
	return out
}

func rawValues(ms []model.Municipality, indCode string, year int) []float64 {
	st := data.Get()
	out := []float64{}
	for _, m := range ms {
		if _, ok := ApplicableIndicators(m)[indCode]; !ok {
			continue
		}
		if o, ok := st.Value(m.ID, indCode, year); ok {
			out = append(out, o.Value)
		}
	}
	return out
}

func rankOf(m model.Municipality, pool []model.Municipality, year int, sector string) int {
	type pair struct {
		id    string
		score float64
	}
	list := []pair{}
	for _, p := range pool {
		var s float64
		if sector == "" {
			s, _ = CompositeAt(p, year)
		} else {
			if _, ok := sectorWeights(p)[sector]; !ok {
				continue
			}
			s = SectorScoreAt(p, sector, year)
		}
		list = append(list, pair{p.ID, s})
	}
	sort.Slice(list, func(i, j int) bool { return list[i].score > list[j].score })
	for i, p := range list {
		if p.id == m.ID {
			return i + 1
		}
	}
	return 0
}

// standardise maps a score onto a cohort-relative index (mean 50, sd 15).
func standardise(value float64, pool []float64) float64 {
	if len(pool) < 2 {
		return 50
	}
	mu := mean(pool)
	sd := stddev(pool, mu)
	if sd < 1e-9 {
		return 50
	}
	return math.Max(0, math.Min(100, 50+15*(value-mu)/sd))
}

// percentile is direction-aware: for lower-is-better indicators, a smaller raw
// value yields a higher percentile.
func percentile(value float64, pool []float64, dir model.Direction) float64 {
	if len(pool) == 0 {
		return 50
	}
	better := 0
	for _, v := range pool {
		if (dir == model.HigherBetter && value > v) || (dir == model.LowerBetter && value < v) {
			better++
		}
	}
	return 100 * float64(better) / float64(len(pool))
}

func mean(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	s := 0.0
	for _, x := range xs {
		s += x
	}
	return s / float64(len(xs))
}

func stddev(xs []float64, mu float64) float64 {
	if len(xs) < 2 {
		return 0
	}
	s := 0.0
	for _, x := range xs {
		s += (x - mu) * (x - mu)
	}
	return math.Sqrt(s / float64(len(xs)-1))
}

func median(xs []float64) float64 {
	if len(xs) == 0 {
		return 0
	}
	c := append([]float64{}, xs...)
	sort.Float64s(c)
	n := len(c)
	if n%2 == 1 {
		return c[n/2]
	}
	return (c[n/2-1] + c[n/2]) / 2
}

// StateMedianSector exposes the state-wide sector median for the forecast engine.
func StateMedianSector(sector string, year int) float64 {
	return round1(median(sectorScores(data.Municipalities, sector, year)))
}

// StateMedianComposite exposes the state-wide composite median.
func StateMedianComposite(year int) float64 {
	return round1(median(compositeScores(data.Municipalities, year)))
}

func head[T any](xs []T, n int) []T {
	if len(xs) < n {
		return xs
	}
	return xs[:n]
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }
func round2(v float64) float64 { return math.Round(v*100) / 100 }
func round3(v float64) float64 { return math.Round(v*1000) / 1000 }
