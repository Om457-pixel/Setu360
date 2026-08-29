package httpapi

import (
	"errors"
	"sort"

	"github.com/gofiber/fiber/v2"

	"setu360/internal/data"
	"setu360/internal/govapi"
	"setu360/internal/scoring"
)

// handleGovData returns the full official government extract plus an honest
// coverage summary. Coverage is published deliberately: the dataset is a
// partial overlay on a modelled pilot, and the API says so.
func handleGovData(c *fiber.Ctx) error {
	if err := data.GovDataErr(); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError,
			"official dataset failed to parse: "+err.Error())
	}
	return c.JSON(fiber.Map{
		"coverage": data.GovCoverageSummary(),
		"records":  data.GovData(),
	})
}

// handleGovDataForULB returns official figures for one ULB.
func handleGovDataForULB(c *fiber.Ctx) error {
	id := c.Params("id")
	m, ok := data.MunicipalityByID(id)
	if !ok {
		return fiber.NewError(fiber.StatusNotFound, "ULB not found")
	}
	recs := data.GovDataFor(id)
	return c.JSON(fiber.Map{
		"municipalityId":  m.ID,
		"name":            m.Name,
		"shortName":       m.ShortName,
		"records":         recs,
		"hasOfficialData": len(recs) > 0,
	})
}

// crossCheckRow compares one ULB's official Swachh Survekshan standing against
// the sanitation score Setu360 computes from filed indicator data.
type crossCheckRow struct {
	MunicipalityID  string  `json:"municipalityId"`
	ShortName       string  `json:"shortName"`
	OfficialRank    int     `json:"officialRank"`
	OfficialRelRank int     `json:"officialRelativeRank"`
	InternalScore   float64 `json:"internalSanitationScore"`
	InternalRelRank int     `json:"internalRelativeRank"`
	RankDelta       int     `json:"rankDelta"`
	Verdict         string  `json:"verdict"`
	Source          string  `json:"source"`
	SourceURL       string  `json:"sourceUrl"`
}

// handleGovCrossCheck is the point of wiring in official data: an independent
// signal to test filed numbers against.
//
// Swachh Survekshan is a third-party field survey. Setu360's sanitation score is
// built from indicators the ULB files. Where the two orderings disagree, at
// least one of them is wrong, and that is worth surfacing rather than smoothing
// over. Ranks are compared *relative to the compared set*, because the official
// rank is national and only some ULBs here appear in it.
func handleGovCrossCheck(c *fiber.Ctx) error {
	year := data.LastYear
	if q := c.QueryInt("year", 0); q >= data.FirstYear && q <= data.LastYear {
		year = q
	}

	// Which Setu360 sector to score, and which official index to compare against.
	sector := c.Query("sector", "sanitation")
	sec, ok := data.SectorByCode(sector)
	if !ok {
		return fiber.NewError(fiber.StatusBadRequest, "unknown sector: "+sector)
	}
	dataset := c.Query("dataset", defaultDatasetFor(sector))

	rows := []crossCheckRow{}
	for _, m := range data.Municipalities {
		rec, ok := data.LatestGovMetric(m.ID, dataset, "national_rank")
		if !ok {
			continue
		}
		rows = append(rows, crossCheckRow{
			MunicipalityID: m.ID,
			ShortName:      m.ShortName,
			OfficialRank:   int(rec.Value),
			InternalScore:  round1(scoring.SectorScoreAt(m, sector, year)),
			Source:         rec.Source,
			SourceURL:      rec.SourceURL,
		})
	}

	if len(rows) < 2 {
		return c.JSON(fiber.Map{
			"year":           year,
			"sector":         sector,
			"sectorName":     sec.Name,
			"dataset":        dataset,
			"datasetLabel":   datasetLabel(dataset),
			"sectorSpecific": datasetIsSectorSpecific(dataset, sector),
			"comparable":     len(rows),
			"rows":           rows,
			"available":      availableRankDatasets(),
			"summary": "Not enough official records to cross-check. " +
				datasetLabel(dataset) + " publishes ranks for fewer than two pilot ULBs.",
		})
	}

	// Relative official rank: order by the national rank.
	sort.Slice(rows, func(i, j int) bool { return rows[i].OfficialRank < rows[j].OfficialRank })
	for i := range rows {
		rows[i].OfficialRelRank = i + 1
	}

	// Relative internal rank: order by our own sanitation score, best first.
	byInternal := make([]int, len(rows))
	for i := range rows {
		byInternal[i] = i
	}
	sort.SliceStable(byInternal, func(a, b int) bool {
		return rows[byInternal[a]].InternalScore > rows[byInternal[b]].InternalScore
	})
	for pos, idx := range byInternal {
		rows[idx].InternalRelRank = pos + 1
	}

	// Verdict per ULB.
	misaligned := 0
	for i := range rows {
		d := rows[i].InternalRelRank - rows[i].OfficialRelRank
		rows[i].RankDelta = d
		switch {
		case d <= -2:
			rows[i].Verdict = "filed_data_flatters"
			misaligned++
		case d >= 2:
			rows[i].Verdict = "filed_data_understates"
			misaligned++
		default:
			rows[i].Verdict = "aligned"
		}
	}

	// Spearman-style agreement on the relative orderings.
	n := float64(len(rows))
	sumD2 := 0.0
	for _, r := range rows {
		d := float64(r.RankDelta)
		sumD2 += d * d
	}
	rho := 1 - (6*sumD2)/(n*(n*n-1))

	sectorSpecific := datasetIsSectorSpecific(dataset, sector)
	caveat := "Official ranks cover " + itoa(len(rows)) + " of " +
		itoa(len(data.Municipalities)) + " pilot ULBs. Absence of a rank is not evidence of poor performance."
	if !sectorSpecific {
		caveat += " " + datasetLabel(dataset) + " is a composite index, not a " +
			sec.Name + " ranking, so this comparison is indicative rather than like-for-like."
	}

	return c.JSON(fiber.Map{
		"year":            year,
		"sector":          sector,
		"sectorName":      sec.Name,
		"dataset":         dataset,
		"datasetLabel":    datasetLabel(dataset),
		"sectorSpecific":  sectorSpecific,
		"comparable":      len(rows),
		"misaligned":      misaligned,
		"rankCorrelation": round1(rho*100) / 100,
		"rows":            rows,
		"available":       availableRankDatasets(),
		"method": "Official " + datasetLabel(dataset) + " national ranks are compared against " +
			"Setu360's computed " + sec.Name + " score, both reduced to ranks within the " +
			"comparable set. |delta| >= 2 positions is treated as material divergence.",
		"caveat": caveat,
	})
}

// defaultDatasetFor picks the most defensible official index for a sector.
// Only sanitation has a genuinely sector-specific national ranking; the others
// fall back to composite indices, which the response labels honestly.
func defaultDatasetFor(sector string) string {
	switch sector {
	case "sanitation":
		return "swachh_survekshan"
	case "governance":
		return "municipal_performance_index"
	default:
		// EoLI covers quality of life: education, health, water supply, mobility.
		return "ease_of_living_index"
	}
}

// datasetIsSectorSpecific reports whether the official index measures the same
// thing as the Setu360 sector, rather than a broad composite.
func datasetIsSectorSpecific(dataset, sector string) bool {
	return dataset == "swachh_survekshan" && sector == "sanitation"
}

// datasetLabel turns a dataset key into its published name.
func datasetLabel(dataset string) string {
	switch dataset {
	case "swachh_survekshan":
		return "Swachh Survekshan"
	case "swachh_vayu_survekshan":
		return "Swachh Vayu Survekshan"
	case "ease_of_living_index":
		return "Ease of Living Index"
	case "municipal_performance_index":
		return "Municipal Performance Index"
	case "census":
		return "Census of India"
	default:
		return dataset
	}
}

// department returns the publishing ministry for a dataset. Attribution matters:
// these indices come from different departments with different mandates and
// methods, and a comparison across them is not apples to apples.
func datasetDepartment(dataset string) (code, name string) {
	switch dataset {
	case "swachh_survekshan", "ease_of_living_index", "municipal_performance_index":
		return "mohua", "Ministry of Housing & Urban Affairs"
	case "swachh_vayu_survekshan":
		return "moefcc", "Ministry of Environment, Forest & Climate Change"
	case "census":
		return "rgi", "Registrar General & Census Commissioner"
	default:
		return "other", "Other"
	}
}

// departmentSector describes what a department's indices actually measure, so
// the UI can label the filter usefully rather than just naming the ministry.
func departmentSector(code string) string {
	switch code {
	case "mohua":
		return "Urban development, sanitation, municipal governance"
	case "moefcc":
		return "Air quality and environment"
	case "rgi":
		return "Population and demographics"
	default:
		return ""
	}
}

// rankDataset describes an official index that carries national_rank values,
// with how many pilot ULBs it covers.
type rankDataset struct {
	Key      string `json:"key"`
	Label    string `json:"label"`
	ULBs     int    `json:"ulbs"`
	Latest   int    `json:"latestYear"`
	Rankable bool   `json:"rankable"`
}

// availableRankDatasets lists which official indices can support a cross-check,
// so the UI can offer only pairings that actually have data.
func availableRankDatasets() []rankDataset {
	type agg struct {
		ulbs   map[string]bool
		latest int
	}
	seen := map[string]*agg{}
	for _, r := range data.GovData() {
		if r.Metric != "national_rank" {
			continue
		}
		a, ok := seen[r.Dataset]
		if !ok {
			a = &agg{ulbs: map[string]bool{}}
			seen[r.Dataset] = a
		}
		a.ulbs[r.MunicipalityID] = true
		if r.Year > a.latest {
			a.latest = r.Year
		}
	}

	out := []rankDataset{}
	for key, a := range seen {
		out = append(out, rankDataset{
			Key:      key,
			Label:    datasetLabel(key),
			ULBs:     len(a.ulbs),
			Latest:   a.latest,
			Rankable: len(a.ulbs) >= 2,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].ULBs != out[j].ULBs {
			return out[i].ULBs > out[j].ULBs
		}
		return out[i].Label < out[j].Label
	})
	return out
}

func itoa(i int) string {
	if i == 0 {
		return "0"
	}
	neg := i < 0
	if neg {
		i = -i
	}
	var b [20]byte
	pos := len(b)
	for i > 0 {
		pos--
		b[pos] = byte('0' + i%10)
		i /= 10
	}
	if neg {
		pos--
		b[pos] = '-'
	}
	return string(b[pos:])
}

// ---------- live data.gov.in connector ----------

// handleGovAPIStatus reports whether the live connector is configured. Safe to
// expose: it returns a key fingerprint, never the key.
func handleGovAPIStatus(c *fiber.Ctx) error {
	st := govapi.Describe()
	return c.JSON(fiber.Map{
		"connector": st,
		"embeddedFallback": fiber.Map{
			"available": len(data.GovData()) > 0,
			"records":   len(data.GovData()),
			"coverage":  data.GovCoverageSummary(),
		},
		"note": "When the live connector is unconfigured or upstream fails, " +
			"/api/govapi/fetch serves the embedded, source-cited dataset and marks live=false.",
	})
}

// handleGovAPIFetch performs a live call to data.gov.in.
//
// It never returns an error purely because the upstream is unavailable. The
// embedded dataset is served instead, with live=false and the reason attached,
// so the UI can show real government data either way and stay honest about
// which path produced it.
func handleGovAPIFetch(c *fiber.Ctx) error {
	opts := govapi.Options{
		ResourceID: c.Query("resource"),
		Limit:      c.QueryInt("limit", 20),
		Offset:     c.QueryInt("offset", 0),
	}
	if f := c.Query("filterField"); f != "" {
		opts.Filters = map[string]string{f: c.Query("filterValue")}
	}

	res, err := govapi.Fetch(c.Context(), opts)
	if err != nil {
		reason := err.Error()
		degraded := "upstream_error"
		if errors.Is(err, govapi.ErrNotConfigured) {
			degraded = "not_configured"
			reason = "DATA_GOV_IN_API_KEY is not set on this deployment"
		}

		// Strict mode (the default for the live panel): fail loudly. Silently
		// substituting stored data for a live feed is what made the UI claim to
		// be live while the machine was offline.
		if c.Query("fallback") != "true" {
			probe := govapi.CheckConnectivity(c.Context())
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"live":     false,
				"degraded": degraded,
				"reason":   reason,
				"probe":    probe,
				"source":   "none",
				"note":     "Live fetch failed. No stored data substituted; pass fallback=true to allow that explicitly.",
			})
		}

		return c.JSON(fiber.Map{
			"live":     false,
			"degraded": degraded,
			"reason":   reason,
			"source":   "embedded",
			"coverage": data.GovCoverageSummary(),
			"records":  data.GovData(),
			"note":     "Served from the embedded source-cited dataset because the live call did not succeed.",
		})
	}

	return c.JSON(fiber.Map{
		"live":     true,
		"cached":   res.Cached,
		"source":   "data.gov.in",
		"result":   res,
		"embedded": fiber.Map{"records": len(data.GovData())},
	})
}

// handleGovAPIRefresh drops the connector cache so the next fetch is live.
func handleGovAPIRefresh(c *fiber.Ctx) error {
	n := govapi.ClearCache()
	return c.JSON(fiber.Map{"cleared": n, "connector": govapi.Describe()})
}

// handleGovAPIProbe reports whether data.gov.in is reachable right now.
//
// This exists so the UI can tell the truth about its own state: with the
// network down it must show an error, not stored data dressed up as live.
func handleGovAPIProbe(c *fiber.Ctx) error {
	probe := govapi.CheckConnectivity(c.Context())

	status := fiber.StatusOK
	if !probe.Reachable {
		// 503 so the frontend's error path fires without special-casing.
		status = fiber.StatusServiceUnavailable
	}

	return c.Status(status).JSON(fiber.Map{
		"probe": probe,
		"storedData": fiber.Map{
			"records":  len(data.GovData()),
			"origin":   "backend/internal/data/govdata/official_results.csv (compiled in via go:embed)",
			"isLive":   false,
			"coverage": data.GovCoverageSummary(),
		},
	})
}

// ---------- municipality comparison on verified figures only ----------

// govCell is one municipality's standing in one official dataset, with movement
// if more than one cycle has been recorded.
type govCell struct {
	Value     float64  `json:"value"`
	Year      int      `json:"year"`
	PrevValue *float64 `json:"prevValue,omitempty"`
	PrevYear  int      `json:"prevYear,omitempty"`
	// Improved is direction-aware: for ranks, a smaller number is better.
	Improved  *bool    `json:"improved,omitempty"`
	Delta     *float64 `json:"delta,omitempty"`
	Unit      string   `json:"unit"`
	Source    string   `json:"source"`
	SourceURL string   `json:"sourceUrl"`
}

// govComparisonRow is one municipality across every official dataset.
type govComparisonRow struct {
	MunicipalityID string             `json:"municipalityId"`
	Name           string             `json:"name"`
	ShortName      string             `json:"shortName"`
	District       string             `json:"district"`
	Population     int                `json:"population"`
	PopTier        string             `json:"popTier"`
	Cells          map[string]govCell `json:"cells"`
	Recorded       int                `json:"recorded"`
}

// handleGovComparison compares municipalities using published government
// figures only. No modelled values appear anywhere in this response, so the
// dashboard can present it as verified without qualification.
//
// Ranks are lower-is-better; scores and populations are higher-is-better. The
// direction is carried per metric so the UI does not have to guess.
func handleGovComparison(c *fiber.Ctx) error {
	metric := c.Query("metric", "national_rank")
	// Optional: restrict to one publishing ministry. "" means all.
	wantDept := c.Query("department", "")

	// Collect every (ulb, dataset) pair that has this metric, keeping the two
	// most recent years so movement can be shown.
	type yv struct {
		year  int
		value float64
		unit  string
		src   string
		url   string
	}
	byULBDataset := map[string]map[string][]yv{}

	// Departments present for this metric, computed before filtering so the
	// dropdown always lists every option rather than only the selected one.
	deptSet := map[string]string{}
	for _, r := range data.GovData() {
		if r.Metric != metric {
			continue
		}
		code, name := datasetDepartment(r.Dataset)
		deptSet[code] = name
	}

	for _, r := range data.GovData() {
		if r.Metric != metric {
			continue
		}
		if code, _ := datasetDepartment(r.Dataset); wantDept != "" && code != wantDept {
			continue
		}
		if byULBDataset[r.MunicipalityID] == nil {
			byULBDataset[r.MunicipalityID] = map[string][]yv{}
		}
		byULBDataset[r.MunicipalityID][r.Dataset] = append(
			byULBDataset[r.MunicipalityID][r.Dataset],
			yv{year: r.Year, value: r.Value, unit: r.Unit, src: r.Source, url: r.SourceURL},
		)
	}

	lowerIsBetter := metric == "national_rank"

	rows := []govComparisonRow{}
	datasetSet := map[string]bool{}

	for _, m := range data.Municipalities {
		perDataset, ok := byULBDataset[m.ID]
		if !ok {
			continue // no verified figures: omit rather than show a blank row
		}

		row := govComparisonRow{
			MunicipalityID: m.ID,
			Name:           m.Name,
			ShortName:      m.ShortName,
			District:       m.District,
			Population:     m.Population,
			PopTier:        m.PopTier,
			Cells:          map[string]govCell{},
		}

		for ds, vals := range perDataset {
			// Newest first.
			sort.Slice(vals, func(i, j int) bool { return vals[i].year > vals[j].year })
			latest := vals[0]
			cell := govCell{
				Value:     latest.value,
				Year:      latest.year,
				Unit:      latest.unit,
				Source:    latest.src,
				SourceURL: latest.url,
			}
			if len(vals) > 1 {
				prev := vals[1]
				pv := prev.value
				d := latest.value - prev.value
				imp := d > 0
				if lowerIsBetter {
					imp = d < 0 // rank fell numerically, so the city improved
				}
				cell.PrevValue = &pv
				cell.PrevYear = prev.year
				cell.Delta = &d
				cell.Improved = &imp
			}
			row.Cells[ds] = cell
			datasetSet[ds] = true
		}
		row.Recorded = len(row.Cells)
		rows = append(rows, row)
	}

	// Most verified coverage first, then larger cities.
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Recorded != rows[j].Recorded {
			return rows[i].Recorded > rows[j].Recorded
		}
		return rows[i].Population > rows[j].Population
	})

	type datasetMeta struct {
		Key            string `json:"key"`
		Label          string `json:"label"`
		LowerIsBetter  bool   `json:"lowerIsBetter"`
		Department     string `json:"department"`
		DepartmentName string `json:"departmentName"`
	}
	datasets := []datasetMeta{}
	for _, k := range sortedStrings(datasetSet) {
		code, name := datasetDepartment(k)
		datasets = append(datasets, datasetMeta{
			Key:            k,
			Label:          datasetLabel(k),
			LowerIsBetter:  lowerIsBetter,
			Department:     code,
			DepartmentName: name,
		})
	}

	// Department options for the filter. Built from the unfiltered set so every
	// choice stays visible after one is selected.
	type deptMeta struct {
		Code    string `json:"code"`
		Name    string `json:"name"`
		Sector  string `json:"sector"`
		Records int    `json:"records"`
	}
	deptCodes := map[string]bool{}
	for c := range deptSet {
		deptCodes[c] = true
	}
	depts := []deptMeta{}
	for _, code := range sortedStrings(deptCodes) {
		n := 0
		for _, r := range data.GovData() {
			if r.Metric != metric {
				continue
			}
			if dc, _ := datasetDepartment(r.Dataset); dc == code {
				n++
			}
		}
		depts = append(depts, deptMeta{
			Code:    code,
			Name:    deptSet[code],
			Sector:  departmentSector(code),
			Records: n,
		})
	}

	return c.JSON(fiber.Map{
		"metric":      metric,
		"department":  wantDept,
		"departments": depts,
		"datasets":    datasets,
		"rows":        rows,
		"ulbsWith":    len(rows),
		"ulbsTotal":   len(data.Municipalities),
		"provenance":  "verified",
		"note": "Every figure here is a published government number held in " +
			"backend/internal/data/govdata/official_results.csv, each with a source URL. " +
			"No modelled values are included.",
	})
}

func sortedStrings(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}
