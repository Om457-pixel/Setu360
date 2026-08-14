// Package copilot answers natural-language questions over the KPI store.
//
// It routes each question to the engine that owns the answer (scoring, anomaly,
// forecast, funds) and composes a grounded reply with citations. If an Anthropic
// API key is present it uses the LLM purely to phrase the retrieved facts; the
// numbers always come from the engines, never from the model, and the
// deterministic answer is the fallback when no key is configured.
package copilot

import (
	"fmt"
	"sort"
	"strings"

	"setu360/internal/anomaly"
	"setu360/internal/data"
	"setu360/internal/forecast"
	"setu360/internal/funds"
	"setu360/internal/model"
	"setu360/internal/scoring"
)

// Citation points back at the exact record behind a claim.
type Citation struct {
	Label      string `json:"label"`
	Source     string `json:"source"`
	Indicator  string `json:"indicator,omitempty"`
	Year       int    `json:"year,omitempty"`
	Provenance string `json:"provenance,omitempty"`
}

// Answer is a grounded copilot response.
type Answer struct {
	Query     string      `json:"query"`
	Intent    string      `json:"intent"`
	Engine    string      `json:"engine"`
	Headline  string      `json:"headline"`
	Body      []string    `json:"body"`
	Citations []Citation  `json:"citations"`
	Data      interface{} `json:"data,omitempty"`
	FollowUps []string    `json:"followUps"`
	Narrated  bool        `json:"llmNarrated"`
}

// Suggestions are the starter prompts shown in the UI.
func Suggestions() []string {
	return []string{
		"Why is Chhatrapati Sambhajinagar behind its peers?",
		"Which municipalities in Maharashtra fell behind peers in healthcare?",
		"Compare Kolhapur and Latur on sanitation",
		"Which ULBs are set to fall below their peer median by 2028?",
		"Where has scheme money been spent without outcomes?",
		"Show me suspicious data submissions",
		"Who leads the 1-5 Lakh cohort?",
	}
}

// Ask routes and answers a question.
func Ask(query string) Answer {
	q := strings.ToLower(strings.TrimSpace(query))
	muns := resolveMunicipalities(q)
	sector := resolveSector(q)

	var a Answer
	switch {
	case hasAny(q, "tamper", "suspicious", "gaming", "gamed", "anomal", "integrity", "fudg", "fake", "trust"):
		a = answerAnomalies(q, muns)
	case hasAny(q, "2028", "forecast", "project", "trajector", "early warning", "fall below", "falling behind", "fell behind", "on track", "trend"):
		a = answerForecast(q, muns, sector)
	case hasAny(q, "fund", "money", "spend", "spent", "amrut", "sbm", "swachh bharat", "smart cities", "utilis", "utiliz", "budget", "crore"):
		a = answerFunds(q, muns, sector)
	case len(muns) >= 2 || hasAny(q, "compare", "versus", " vs "):
		a = answerCompare(q, muns, sector)
	case len(muns) == 1 && hasAny(q, "why", "behind", "gap", "weak", "worst", "problem", "lagging", "fix", "improve"):
		a = answerWhy(q, muns[0], sector)
	case len(muns) == 1:
		a = answerProfile(q, muns[0], sector)
	case hasAny(q, "lead", "top", "best", "rank", "leaderboard", "who is", "cohort", "worst"):
		a = answerLeaderboard(q, sector)
	default:
		a = answerLeaderboard(q, sector)
	}
	a.Query = query
	if narrated, ok := narrate(a); ok {
		a.Body = narrated
		a.Narrated = true
	}
	return a
}

// ---------- intent handlers ----------

func answerWhy(q string, m model.Municipality, sector string) Answer {
	as, ok := scoring.Assess(m.ID, data.LastYear)
	if !ok {
		return Answer{Intent: "unknown", Headline: "No data for that ULB."}
	}
	a := Answer{Intent: "gap_attribution", Engine: "scoring (explainable gap attribution)"}
	a.Headline = fmt.Sprintf(
		"%s scores %.1f/100 (±%.1f) — rank %d of %d in the %s cohort.",
		m.ShortName, as.Composite, as.Uncertainty, as.CohortRank, as.CohortSize, m.PopTier)

	gaps := as.TopGaps
	if sector != "" {
		gaps = nil
		for _, s := range as.Sectors {
			if s.Code == sector {
				gaps = headIS(s.Indicators, 4)
			}
		}
	}
	lines := []string{}
	if sector == "" {
		secs := append([]scoring.SectorScore{}, as.Sectors...)
		sort.Slice(secs, func(i, j int) bool { return secs[i].GapSharePct > secs[j].GapSharePct })
		parts := []string{}
		for i, s := range secs {
			if i >= 3 {
				break
			}
			parts = append(parts, fmt.Sprintf("%s %.0f%%", s.Name, s.GapSharePct))
		}
		lines = append(lines, "The score gap breaks down by sector as: "+strings.Join(parts, ", ")+".")
	}
	for _, g := range gaps {
		lines = append(lines, fmt.Sprintf(
			"%s accounts for %.0f%% of the total score gap — currently %.1f%s against a target of %.0f%s, and %.0fth percentile in the cohort.",
			g.Name, g.GapSharePct, g.RawValue, unitSuffix(g.Unit), g.TargetRef, unitSuffix(g.Unit), g.CohortPercentile))
		a.Citations = append(a.Citations, Citation{
			Label: g.Name, Source: g.Source, Indicator: g.Code,
			Year: data.LastYear, Provenance: string(g.Provenance),
		})
	}
	if len(as.MaskedProblems) > 0 {
		mp := as.MaskedProblems[0]
		lines = append(lines, fmt.Sprintf(
			"Caution: the composite masks a problem. %s sits at the %.0fth cohort percentile (%.1f%s) despite the overall score being above the state median.",
			mp.Name, mp.CohortPercentile, mp.RawValue, unitSuffix(mp.Unit)))
	}
	if len(as.ScopeExclusions) > 0 {
		lines = append(lines, fmt.Sprintf(
			"Scope note: %d indicator(s) were excluded because this ULB does not operate the underlying service, and the remaining weights were renormalised.",
			len(as.ScopeExclusions)))
	}
	a.Body = lines
	a.Data = as.TopGaps
	a.FollowUps = []string{
		fmt.Sprintf("What is %s projected to score by 2028?", m.ShortName),
		fmt.Sprintf("How has %s used scheme money?", m.ShortName),
		fmt.Sprintf("Compare %s with the cohort leader", m.ShortName),
	}
	return a
}

func answerProfile(q string, m model.Municipality, sector string) Answer {
	as, _ := scoring.Assess(m.ID, data.LastYear)
	a := Answer{Intent: "profile", Engine: "scoring"}
	a.Headline = fmt.Sprintf(
		"%s: composite %.1f/100, state rank %d of %d, cohort rank %d of %d (%s).",
		m.ShortName, as.Composite, as.StateRank, as.StateTotal, as.CohortRank, as.CohortSize, m.PopTier)
	for _, s := range as.Sectors {
		if sector != "" && s.Code != sector {
			continue
		}
		a.Body = append(a.Body, fmt.Sprintf(
			"%s: %.1f (cohort median %.1f, %+.1f year on year, cohort rank %d/%d).",
			s.Name, s.Score, s.CohortMedian, s.YoYDelta, s.CohortRank, s.CohortSize))
	}
	a.Body = append(a.Body, fmt.Sprintf(
		"Data confidence %s — %d of %d indicators behind this score are corroborated (published or independently cross-checked); the remaining %d are ULB self-reported and Ed25519-signed.",
		as.Confidence, as.DataQuality.Corroborated, as.DataQuality.Total, as.DataQuality.SelfReported))
	a.Data = as
	a.FollowUps = []string{
		fmt.Sprintf("Why is %s behind its peers?", m.ShortName),
		fmt.Sprintf("Is %s on track by 2028?", m.ShortName),
	}
	return a
}

func answerCompare(q string, muns []model.Municipality, sector string) Answer {
	if len(muns) < 2 {
		return answerLeaderboard(q, sector)
	}
	a := Answer{Intent: "comparison", Engine: "scoring (peer-normalised)"}
	if sector == "" {
		sector = ""
	}
	type row struct {
		m     model.Municipality
		as    scoring.Assessment
		score float64
	}
	rows := []row{}
	for _, m := range muns {
		as, _ := scoring.Assess(m.ID, data.LastYear)
		s := as.Composite
		if sector != "" {
			s = scoring.SectorScoreAt(m, sector, data.LastYear)
		}
		rows = append(rows, row{m, as, s})
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].score > rows[j].score })
	label := "composite"
	if sector != "" {
		if s, ok := data.SectorByCode(sector); ok {
			label = s.Name
		}
	}
	a.Headline = fmt.Sprintf("On %s, %s leads at %.1f; %s trails at %.1f — a %.1f point spread.",
		label, rows[0].m.ShortName, rows[0].score,
		rows[len(rows)-1].m.ShortName, rows[len(rows)-1].score,
		rows[0].score-rows[len(rows)-1].score)

	for _, r := range rows {
		note := ""
		if r.m.PopTier != rows[0].m.PopTier {
			note = fmt.Sprintf(" Different cohort (%s), so read the peer-normalised score of %.1f rather than the raw rank.", r.m.PopTier, r.as.PeerScore)
		}
		a.Body = append(a.Body, fmt.Sprintf(
			"%s — %.1f on %s, cohort rank %d/%d, per-capita municipal budget ₹%.0f.%s",
			r.m.ShortName, r.score, label, r.as.CohortRank, r.as.CohortSize, r.m.PerCapitaBudget(), note))
	}
	// Where does the difference actually come from?
	if sector != "" {
		best, worst := rows[0].m, rows[len(rows)-1].m
		diffs := indicatorDiffs(best, worst, sector)
		for _, d := range diffs {
			a.Body = append(a.Body, d)
		}
	}
	a.Data = rows
	a.FollowUps = []string{
		fmt.Sprintf("Why is %s behind?", rows[len(rows)-1].m.ShortName),
		fmt.Sprintf("How much has %s spent per resident?", rows[len(rows)-1].m.ShortName),
	}
	return a
}

func indicatorDiffs(a, b model.Municipality, sector string) []string {
	st := data.Get()
	type d struct {
		name string
		gap  float64
		line string
	}
	out := []d{}
	for _, ind := range data.IndicatorsBySector(sector) {
		oa, ok1 := st.Value(a.ID, ind.Code, data.LastYear)
		ob, ok2 := st.Value(b.ID, ind.Code, data.LastYear)
		if !ok1 || !ok2 {
			continue
		}
		sa, sb := data.Goalpost(ind, oa.Value), data.Goalpost(ind, ob.Value)
		out = append(out, d{ind.Name, sa - sb, fmt.Sprintf(
			"Biggest single driver: %s — %s at %.1f%s vs %s at %.1f%s (%.0f score points).",
			ind.Name, a.ShortName, oa.Value, unitSuffix(ind.Unit), b.ShortName, ob.Value, unitSuffix(ind.Unit), sa-sb)})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].gap > out[j].gap })
	lines := []string{}
	for i, x := range out {
		if i >= 2 {
			break
		}
		lines = append(lines, x.line)
	}
	return lines
}

func answerLeaderboard(q string, sector string) Answer {
	tier := resolveTier(q)
	rows := scoring.Leaderboard(data.LastYear, sector, tier)
	label := "composite development score"
	if sector != "" {
		if s, ok := data.SectorByCode(sector); ok {
			label = s.Name
		}
	}
	scopeLabel := "Maharashtra"
	if tier != "" {
		scopeLabel = tier + " cohort"
	}
	a := Answer{Intent: "leaderboard", Engine: "scoring"}
	if len(rows) == 0 {
		a.Headline = "No ULBs matched that filter."
		return a
	}
	worstFirst := hasAny(q, "worst", "bottom", "lowest", "behind")
	a.Headline = fmt.Sprintf("%s leaderboard on %s, %d (%d ULBs): %s leads at %.1f.",
		scopeLabel, label, data.LastYear, len(rows), rows[0].Municipality.ShortName, rows[0].Score)
	list := rows
	if worstFirst {
		list = reverse(rows)
		a.Headline = fmt.Sprintf("%s, weakest first on %s, %d: %s is last at %.1f.",
			scopeLabel, label, data.LastYear, list[0].Municipality.ShortName, list[0].Score)
	}
	for i, r := range list {
		if i >= 5 {
			break
		}
		a.Body = append(a.Body, fmt.Sprintf(
			"%d. %s — %.1f (±%.1f), %+.1f year on year, cohort rank %d, peer-normalised %.0f.",
			r.Rank, r.Municipality.ShortName, r.Score, r.Uncertainty, r.YoYDelta, r.CohortRank, r.PeerScore))
	}
	a.Body = append(a.Body,
		"Raw ranks are shown for transparency, but comparisons should be read inside a population tier — a 76,000-person council and a 12-million-person corporation do not run the same services.")
	a.Data = rows
	a.FollowUps = []string{
		fmt.Sprintf("Why is %s behind its peers?", list[len(list)-1].Municipality.ShortName),
		"Which ULBs are set to fall below their peer median by 2028?",
	}
	return a
}

func answerForecast(q string, muns []model.Municipality, sector string) Answer {
	a := Answer{Intent: "forecast", Engine: "forecast (OLS trend vs peer-median trend)"}
	if len(muns) == 1 {
		r, ok := forecast.Project(muns[0].ID, sector)
		if !ok {
			a.Headline = "Not enough history to project that ULB."
			return a
		}
		a.Headline = r.Message
		a.Body = append(a.Body, fmt.Sprintf(
			"%s is at %.1f today and projects to %.1f by %d (band %.1f-%.1f). Peer median moves from %.1f to %.1f over the same window.",
			r.ScopeName, r.Current, r.Projected2028, data.LastYear+forecast.HorizonYears,
			r.Projection[len(r.Projection)-1].Low, r.Projection[len(r.Projection)-1].High,
			r.PeerMedianNow, r.PeerMedian2028))
		a.Body = append(a.Body, "Method: "+r.Method+fmt.Sprintf(" Trend fit R² = %.2f.", r.R2))
		a.Data = r
		return a
	}
	warnings := forecast.EarlyWarnings()
	if sector != "" {
		filtered := []forecast.Result{}
		for _, w := range warnings {
			if w.Scope == sector {
				filtered = append(filtered, w)
			}
		}
		warnings = filtered
	}
	sort.Slice(warnings, func(i, j int) bool { return warnings[i].SlopePerYear < warnings[j].SlopePerYear })
	if len(warnings) == 0 {
		a.Headline = "No ULB in this scope is projected to fall behind its cohort by 2028."
		return a
	}
	a.Headline = fmt.Sprintf("%d ULB/sector trajectories are heading the wrong way relative to their peer cohort.", len(warnings))
	for i, w := range warnings {
		if i >= 5 {
			break
		}
		a.Body = append(a.Body, fmt.Sprintf("%s — %s: %s", w.Municipality, w.ScopeName, w.Message))
	}
	a.Data = warnings
	a.FollowUps = []string{
		fmt.Sprintf("Why is %s behind its peers?", warnings[0].Municipality),
		"Where has scheme money been spent without outcomes?",
	}
	return a
}

func answerFunds(q string, muns []model.Municipality, sector string) Answer {
	a := Answer{Intent: "fund_outcome", Engine: "funds (spend-to-outcome correlation)"}
	an := funds.Analyse()
	if len(muns) == 1 {
		rows := funds.ForMunicipality(muns[0].ID)
		a.Headline = fmt.Sprintf("%s: scheme utilisation against outcome movement, %d-%d.", muns[0].ShortName, an.FromYear, an.ToYear)
		for _, r := range rows {
			a.Body = append(a.Body, fmt.Sprintf(
				"%s — ₹%.1f cr released, %.0f%% utilised (₹%.0f per resident), %s moved %+.1f points. %s",
				r.Scheme, r.ReleasedCrore, r.UtilisationPct, r.SpendPerCapita, r.SectorName, r.ScoreDelta, r.Recommendation))
		}
		a.Data = rows
		return a
	}
	if hasAny(q, "without outcome", "no outcome", "wasted", "flat", "audit", "inefficien") || len(an.SpendNoOutcome) > 0 {
		a.Headline = "Highest spend with least outcome movement:"
		for _, r := range an.SpendNoOutcome {
			a.Body = append(a.Body, fmt.Sprintf("%s — %s", r.Municipality, r.Recommendation))
		}
		for _, r := range an.BestPractice {
			a.Body = append(a.Body, fmt.Sprintf("Contrast: %s — %s", r.Municipality, r.Recommendation))
			break
		}
	}
	for _, c := range an.BySector {
		if sector != "" && c.Sector != sector {
			continue
		}
		a.Body = append(a.Body, fmt.Sprintf(
			"%s: correlation between per-capita utilisation and score movement is r = %.2f across %d ULBs. %s",
			c.SectorName, c.Pearson, c.N, c.Reading))
	}
	if a.Headline == "" {
		a.Headline = "Fund-to-outcome correlation across Maharashtra ULBs:"
	}
	if a.Data == nil {
		a.Data = an.BySector
	}
	a.FollowUps = []string{"Show me suspicious data submissions", "Which ULBs are falling behind their cohort?"}
	return a
}

func answerAnomalies(q string, muns []model.Municipality) Answer {
	a := Answer{Intent: "data_integrity", Engine: "anomaly (anti-gaming screen)"}
	flags := anomaly.Scan()
	if len(muns) == 1 {
		flags = anomaly.ScanMunicipality(muns[0].ID)
	}
	sum := anomaly.Summarise(flags)
	a.Headline = fmt.Sprintf("%d integrity flags raised across %d ULBs (%d high severity) from %d screened series.",
		sum.Total, sum.AffectedULBs, sum.High, sum.ScreenedSeries)
	for i, f := range flags {
		if i >= 4 {
			break
		}
		a.Body = append(a.Body, fmt.Sprintf("[%s] %s, %s %d — %s %s",
			strings.ToUpper(f.Severity), f.Municipality, f.Indicator, f.Year, f.Rationale, f.Action))
		a.Citations = append(a.Citations, Citation{
			Label: f.Municipality + " / " + f.Indicator, Source: "signed ULB submission",
			Indicator: f.IndicatorCode, Year: f.Year, Provenance: string(f.Provenance),
		})
	}
	a.Body = append(a.Body, "Every submission is Ed25519-signed by the ULB, so a flagged value is traceable to whoever certified it.")
	a.Data = flags
	a.FollowUps = []string{"Verify a submission signature", "Where has scheme money been spent without outcomes?"}
	return a
}

// ---------- resolution ----------

type alias struct {
	text  string
	munID string
}

var aliases = []alias{
	{"greater mumbai", "mh-mcgm"}, {"navi mumbai", "mh-nmmc"}, {"nmmc", "mh-nmmc"},
	{"mcgm", "mh-mcgm"}, {"bmc", "mh-mcgm"}, {"mumbai", "mh-mcgm"},
	{"pimpri-chinchwad", "mh-pcmc"}, {"pimpri", "mh-pcmc"}, {"chinchwad", "mh-pcmc"}, {"pcmc", "mh-pcmc"},
	{"pune", "mh-pmc"}, {"pmc", "mh-pmc"},
	{"nagpur", "mh-nmc-nagpur"}, {"nashik", "mh-nmc-nashik"}, {"thane", "mh-tmc"},
	{"chhatrapati sambhajinagar", "mh-csmc"}, {"sambhajinagar", "mh-csmc"}, {"aurangabad", "mh-csmc"}, {"csmc", "mh-csmc"},
	{"solapur", "mh-smc-solapur"}, {"kolhapur", "mh-kmc-kolhapur"},
	{"sangli-miraj-kupwad", "mh-smkmc-sangli"}, {"sangli", "mh-smkmc-sangli"}, {"miraj", "mh-smkmc-sangli"},
	{"amravati", "mh-amc-amravati"}, {"jalgaon", "mh-jmc-jalgaon"},
	{"latur", "mh-lmc-latur"},
	{"ahilyanagar", "mh-anmc-ahmednagar"}, {"ahmednagar", "mh-anmc-ahmednagar"},
	{"chandrapur", "mh-cmc-chandrapur"}, {"ratnagiri", "mh-mc-ratnagiri"},
	{"baramati", "mh-mc-baramati"}, {"chiplun", "mh-mc-chiplun"},
}

func resolveMunicipalities(q string) []model.Municipality {
	found := []model.Municipality{}
	seen := map[string]bool{}
	work := q
	for _, al := range aliases {
		if strings.Contains(work, al.text) && !seen[al.munID] {
			if m, ok := data.MunicipalityByID(al.munID); ok {
				found = append(found, m)
				seen[al.munID] = true
				work = strings.ReplaceAll(work, al.text, "")
			}
		}
	}
	return found
}

var sectorAliases = map[string][]string{
	"sanitation":     {"sanitation", "swachh", "waste", "garbage", "sewer", "sewage", "toilet", "cleanliness", "odf"},
	"healthcare":     {"health", "hospital", "medical", "doctor", "imr", "immunis", "immuniz", "clinic", "beds"},
	"education":      {"education", "school", "literacy", "dropout", "pupil", "teacher", "udise"},
	"infrastructure": {"infrastructure", "water", "road", "transport", "transit", "bus", "supply", "pipe"},
	"governance":     {"governance", "finance", "revenue", "grievance", "digital", "online", "audit", "capex"},
}

func resolveSector(q string) string {
	for code, words := range sectorAliases {
		for _, w := range words {
			if strings.Contains(q, w) {
				return code
			}
		}
	}
	return ""
}

func resolveTier(q string) string {
	switch {
	case hasAny(q, "million", "metro", "big cit", "large cit"):
		return "Million+"
	case hasAny(q, "5-10 lakh", "5 to 10 lakh"):
		return "5-10 Lakh"
	case hasAny(q, "1-5 lakh", "1 to 5 lakh"):
		return "1-5 Lakh"
	case hasAny(q, "below 1 lakh", "small town", "municipal council", "council"):
		return "Below 1 Lakh"
	}
	return ""
}

// ---------- helpers ----------

func hasAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}

func unitSuffix(u string) string {
	if u == "%" {
		return "%"
	}
	return " " + u
}

func reverse(rows []scoring.LeaderboardRow) []scoring.LeaderboardRow {
	out := append([]scoring.LeaderboardRow{}, rows...)
	for i, j := 0, len(out)-1; i < j; i, j = i+1, j-1 {
		out[i], out[j] = out[j], out[i]
	}
	return out
}

func headIS(xs []scoring.IndicatorScore, n int) []scoring.IndicatorScore {
	if len(xs) < n {
		return xs
	}
	return xs[:n]
}
