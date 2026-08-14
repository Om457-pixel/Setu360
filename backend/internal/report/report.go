// Package report generates the one-click policy brief: everything an official
// needs on one page, with the scheme linkage that turns a gap into a funding ask.
package report

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"setu360/internal/anomaly"
	"setu360/internal/data"
	"setu360/internal/forecast"
	"setu360/internal/funds"
	"setu360/internal/integrity"
	"setu360/internal/scoring"
)

// schemeLinkage maps a weak sector to the funding window that can close the gap.
var schemeLinkage = map[string]struct{ Scheme, Window, Action string }{
	"sanitation": {"SBM-U 2.0", "Solid waste & used-water management component",
		"File a DPR for processing capacity under the SBM-U 2.0 solid waste window; state share is available in the current FY."},
	"infrastructure": {"AMRUT 2.0", "Universal water supply & non-revenue-water reduction",
		"AMRUT 2.0 funds NRW reduction and metering directly — a bankable DPR here has the shortest approval path."},
	"healthcare": {"NUHM / PM-ABHIM", "Urban health & wellness centre expansion",
		"Claim additional Urban HWCs under NUHM; the sanctioned norm is one per 50,000 urban population."},
	"education": {"Samagra Shiksha", "Secondary retention & digital classroom grants",
		"Route retention interventions through Samagra Shiksha's out-of-school and digital-classroom components."},
	"governance": {"Smart Cities Mission / NUDM", "Municipal e-governance & financial reform",
		"Use NUDM reference applications for online service delivery rather than a fresh procurement."},
}

// Section is one narrative block of the brief.
type Section struct {
	Title string   `json:"title"`
	Lines []string `json:"lines"`
}

// Action is one recommendation with its funding route.
type Action struct {
	Priority   int     `json:"priority"`
	Sector     string  `json:"sector"`
	Indicator  string  `json:"indicator"`
	Current    string  `json:"current"`
	Target     string  `json:"target"`
	GapShare   float64 `json:"gapSharePct"`
	PointsGain float64 `json:"potentialPointsGain"`
	Scheme     string  `json:"scheme"`
	Window     string  `json:"window"`
	Action     string  `json:"action"`
}

// Brief is the structured policy brief.
type Brief struct {
	Title        string             `json:"title"`
	Municipality string             `json:"municipality"`
	ULBType      string             `json:"ulbType"`
	District     string             `json:"district"`
	State        string             `json:"state"`
	Population   int                `json:"population"`
	PopTier      string             `json:"popTier"`
	Year         int                `json:"year"`
	GeneratedAt  string             `json:"generatedAt"`
	Composite    float64            `json:"composite"`
	CILow        float64            `json:"ciLow"`
	CIHigh       float64            `json:"ciHigh"`
	Confidence   string             `json:"confidence"`
	CohortRank   int                `json:"cohortRank"`
	CohortSize   int                `json:"cohortSize"`
	StateRank    int                `json:"stateRank"`
	StateTotal   int                `json:"stateTotal"`
	Executive    []string           `json:"executiveSummary"`
	Sections     []Section          `json:"sections"`
	Actions      []Action           `json:"actions"`
	Sectors      []scoring.SectorScore `json:"sectors"`
	Integrity    []anomaly.Flag     `json:"integrityFlags"`
	Signature    string             `json:"signatureFingerprint"`
	Provenance   string             `json:"provenanceNote"`
}

// Build assembles the brief for one ULB.
func Build(munID string, year int) (Brief, bool) {
	as, ok := scoring.Assess(munID, year)
	if !ok {
		return Brief{}, false
	}
	m := as.Municipality
	b := Brief{
		Title:        "Setu360 Municipal Performance Brief",
		Municipality: m.Name, ULBType: m.ULBType, District: m.District, State: m.State,
		Population: m.Population, PopTier: m.PopTier, Year: year,
		GeneratedAt: time.Now().Format("02 Jan 2006, 15:04 IST"),
		Composite:   as.Composite, CILow: as.CILow, CIHigh: as.CIHigh, Confidence: as.Confidence,
		CohortRank: as.CohortRank, CohortSize: as.CohortSize,
		StateRank: as.StateRank, StateTotal: as.StateTotal,
		Sectors:   as.Sectors,
		Integrity: anomaly.ScanMunicipality(munID),
	}

	fc, _ := forecast.Project(munID, "")

	b.Executive = []string{
		fmt.Sprintf("%s scores %.1f out of 100 on the Setu360 composite for %d, with a provenance-weighted band of %.1f to %.1f (confidence: %s).",
			m.ShortName, as.Composite, year, as.CILow, as.CIHigh, as.Confidence),
		fmt.Sprintf("That places it %d of %d in the %s peer cohort and %d of %d across %s. Peer-normalised index: %.0f (cohort mean is 50).",
			as.CohortRank, as.CohortSize, m.PopTier, as.StateRank, as.StateTotal, m.State, as.PeerScore),
		fc.Message,
	}
	if len(as.TopGaps) > 0 {
		g := as.TopGaps[0]
		b.Executive = append(b.Executive, fmt.Sprintf(
			"The single largest contributor to the score gap is %s, responsible for %.0f%% of all points forgone.",
			g.Name, g.GapSharePct))
	}

	// Score composition
	comp := Section{Title: "How the score is composed"}
	for _, s := range as.Sectors {
		comp.Lines = append(comp.Lines, fmt.Sprintf(
			"%s — %.1f/100, weight %.0f%% of the composite, cohort median %.1f, cohort rank %d of %d, %+.1f year on year.",
			s.Name, s.Score, s.Weight*100, s.CohortMedian, s.CohortRank, s.CohortSize, s.YoYDelta))
	}
	if len(as.ScopeExclusions) > 0 {
		comp.Lines = append(comp.Lines, "Scope normalisation applied — indicators excluded because this ULB does not operate the service: "+join(as.ScopeExclusions))
	}
	b.Sections = append(b.Sections, comp)

	// Gap attribution
	gap := Section{Title: "Where the points are being lost"}
	secs := append([]scoring.SectorScore{}, as.Sectors...)
	sort.Slice(secs, func(i, j int) bool { return secs[i].GapSharePct > secs[j].GapSharePct })
	secParts := []string{}
	for _, s := range secs {
		secParts = append(secParts, fmt.Sprintf("%s %.0f%%", s.Name, s.GapSharePct))
	}
	gap.Lines = append(gap.Lines, "Sector attribution of the total score gap: "+strings.Join(secParts, ", ")+".")
	for _, g := range as.TopGaps {
		gap.Lines = append(gap.Lines, fmt.Sprintf(
			"%s — %.0f%% of the total gap. Current %.1f%s against target %.0f%s, cohort median %.1f%s, %.0fth cohort percentile. Source: %s (%s).",
			g.Name, g.GapSharePct, g.RawValue, suffix(g.Unit), g.TargetRef, suffix(g.Unit),
			g.CohortMedianRaw, suffix(g.Unit), g.CohortPercentile, g.Source, g.Provenance))
	}
	b.Sections = append(b.Sections, gap)

	if len(as.MaskedProblems) > 0 {
		mask := Section{Title: "Problems the composite score is masking"}
		for _, mp := range as.MaskedProblems {
			mask.Lines = append(mask.Lines, fmt.Sprintf(
				"%s sits at the %.0fth cohort percentile (%.1f%s, score %.1f) even though the overall composite is above the state median. A headline rank would hide this.",
				mp.Name, mp.CohortPercentile, mp.RawValue, suffix(mp.Unit), mp.Score))
		}
		b.Sections = append(b.Sections, mask)
	}

	if len(as.TopStrengths) > 0 {
		st := Section{Title: "Strengths worth protecting"}
		for _, s := range as.TopStrengths {
			st.Lines = append(st.Lines, fmt.Sprintf("%s — score %.1f (%.1f%s), %.0fth cohort percentile.",
				s.Name, s.Score, s.RawValue, suffix(s.Unit), s.CohortPercentile))
		}
		b.Sections = append(b.Sections, st)
	}

	// Fund conversion
	fRows := funds.ForMunicipality(munID)
	if len(fRows) > 0 {
		fs := Section{Title: "Scheme money against outcomes"}
		for _, r := range fRows {
			fs.Lines = append(fs.Lines, fmt.Sprintf(
				"%s — ₹%.1f cr released, %.0f%% utilised (₹%.0f per resident); %s moved %+.1f points over %d-%d. %s",
				r.Scheme, r.ReleasedCrore, r.UtilisationPct, r.SpendPerCapita, r.SectorName, r.ScoreDelta,
				data.FirstYear, data.LastYear, r.Recommendation))
		}
		b.Sections = append(b.Sections, fs)
	}

	// Integrity
	intg := Section{Title: "Data integrity"}
	intg.Lines = append(intg.Lines, fmt.Sprintf(
		"Of the %d indicators behind this score, %d are corroborated (%d transcribed from a published index, %d independently cross-checked against sensor, satellite or citizen signals) and %d are ULB self-reported. Every self-reported value is Ed25519-signed at submission, so it remains traceable to the officer who certified it.",
		as.DataQuality.Total, as.DataQuality.Corroborated, as.DataQuality.Published,
		as.DataQuality.Proxy, as.DataQuality.SelfReported))
	if len(b.Integrity) == 0 {
		intg.Lines = append(intg.Lines, "No anomalies were raised against this ULB's submissions in the screened window.")
	}
	for _, f := range b.Integrity {
		intg.Lines = append(intg.Lines, fmt.Sprintf("[%s] %s, %d — %s %s",
			upper(f.Severity), f.Indicator, f.Year, f.Rationale, f.Action))
	}
	b.Sections = append(b.Sections, intg)

	// Actions with scheme linkage
	for i, g := range as.TopGaps {
		if i >= 3 {
			break
		}
		link := schemeLinkage[g.Sector]
		b.Actions = append(b.Actions, Action{
			Priority: i + 1, Sector: sectorName(g.Sector), Indicator: g.Name,
			Current: fmt.Sprintf("%.1f%s", g.RawValue, suffix(g.Unit)),
			Target:  fmt.Sprintf("%.0f%s", g.TargetRef, suffix(g.Unit)),
			GapShare: g.GapSharePct, PointsGain: g.PointsLost,
			Scheme: link.Scheme, Window: link.Window, Action: link.Action,
		})
	}

	pk := integrity.PublicKeyHex(munID)
	if len(pk) > 24 {
		pk = pk[:24] + "…"
	}
	b.Signature = fmt.Sprintf("%s key %s (%s, %s)", integrity.Algorithm, pk, m.ShortName, integrity.PQCTarget)
	b.Provenance = "Prototype dataset: 19 Maharashtra ULBs, 2019-2025. Indicator definitions, goalposts and sources follow MoHUA EoLI/MPI, Swachh Survekshan, AMRUT SLB, UDISE+ and NHM HMIS conventions. Values are calibrated to published national ranges for demonstration and are not a substitute for the official index."
	return b, true
}

func sectorName(code string) string {
	if s, ok := data.SectorByCode(code); ok {
		return s.Name
	}
	return code
}

func suffix(u string) string {
	if u == "%" {
		return "%"
	}
	return " " + u
}

func join(xs []string) string {
	out := ""
	for i, x := range xs {
		if i > 0 {
			out += "; "
		}
		out += x
	}
	return out
}

func upper(s string) string {
	out := []rune(s)
	for i, r := range out {
		if r >= 'a' && r <= 'z' {
			out[i] = r - 32
		}
	}
	return string(out)
}
