package data

import (
	"embed"
	"encoding/csv"
	"io"
	"sort"
	"strconv"
	"strings"
	"sync"
)

// govFS carries the official government dataset extract. Embedding keeps the
// figures in the binary: no filesystem access at runtime (Vercel's serverless
// filesystem is read-only) and no outbound call on the request path.
//
//go:embed govdata/*.csv
var govFS embed.FS

// GovRecord is a single published government figure. Unlike model.Observation,
// which may be modelled, every GovRecord is transcribed from a citable source.
type GovRecord struct {
	MunicipalityID string  `json:"municipalityId"`
	Dataset        string  `json:"dataset"`
	Year           int     `json:"year"`
	Metric         string  `json:"metric"`
	Value          float64 `json:"value"`
	Unit           string  `json:"unit"`
	Source         string  `json:"source"`
	SourceURL      string  `json:"sourceUrl"`
}

var (
	govOnce    sync.Once
	govRecords []GovRecord
	govErr     error
)

// GovData returns every official record, sorted by ULB, dataset, year, metric.
func GovData() []GovRecord {
	govOnce.Do(loadGovData)
	return govRecords
}

// GovDataErr reports a parse failure, if any. The dataset is embedded and
// version-controlled, so a failure here means the CSV was edited badly.
func GovDataErr() error {
	govOnce.Do(loadGovData)
	return govErr
}

func loadGovData() {
	entries, err := govFS.ReadDir("govdata")
	if err != nil {
		govErr = err
		return
	}
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".csv") {
			continue
		}
		recs, err := parseGovCSV("govdata/" + e.Name())
		if err != nil {
			govErr = err
			return
		}
		govRecords = append(govRecords, recs...)
	}
	sort.Slice(govRecords, func(i, j int) bool {
		a, b := govRecords[i], govRecords[j]
		if a.MunicipalityID != b.MunicipalityID {
			return a.MunicipalityID < b.MunicipalityID
		}
		if a.Dataset != b.Dataset {
			return a.Dataset < b.Dataset
		}
		if a.Year != b.Year {
			return a.Year < b.Year
		}
		return a.Metric < b.Metric
	})
}

func parseGovCSV(name string) ([]GovRecord, error) {
	f, err := govFS.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	r := csv.NewReader(f)
	r.Comment = '#'        // allow provenance notes in the file
	r.FieldsPerRecord = -1 // tolerate trailing commas in URLs
	r.TrimLeadingSpace = true

	out := []GovRecord{}
	header := true
	for {
		row, err := r.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
		if header {
			header = false
			continue // skip the column-name row
		}
		if len(row) < 8 {
			continue // malformed line: skip rather than fail the whole dataset
		}
		year, err := strconv.Atoi(strings.TrimSpace(row[2]))
		if err != nil {
			continue
		}
		val, err := strconv.ParseFloat(strings.TrimSpace(row[4]), 64)
		if err != nil {
			continue
		}
		out = append(out, GovRecord{
			MunicipalityID: strings.TrimSpace(row[0]),
			Dataset:        strings.TrimSpace(row[1]),
			Year:           year,
			Metric:         strings.TrimSpace(row[3]),
			Value:          val,
			Unit:           strings.TrimSpace(row[5]),
			Source:         strings.TrimSpace(row[6]),
			SourceURL:      strings.TrimSpace(row[7]),
		})
	}
	return out, nil
}

// GovMetric looks up one official figure.
func GovMetric(munID, dataset, metric string, year int) (GovRecord, bool) {
	for _, r := range GovData() {
		if r.MunicipalityID == munID && r.Dataset == dataset &&
			r.Metric == metric && r.Year == year {
			return r, true
		}
	}
	return GovRecord{}, false
}

// GovDataFor returns every official record for one ULB.
func GovDataFor(munID string) []GovRecord {
	out := []GovRecord{}
	for _, r := range GovData() {
		if r.MunicipalityID == munID {
			out = append(out, r)
		}
	}
	return out
}

// LatestGovMetric returns the most recent official value for a metric.
func LatestGovMetric(munID, dataset, metric string) (GovRecord, bool) {
	var best GovRecord
	found := false
	for _, r := range GovData() {
		if r.MunicipalityID == munID && r.Dataset == dataset && r.Metric == metric {
			if !found || r.Year > best.Year {
				best, found = r, true
			}
		}
	}
	return best, found
}

// GovCoverage summarises how much of the pilot is backed by official figures.
// This is deliberately surfaced in the API: the honest number is more useful
// than an implied claim that everything is government-sourced.
type GovCoverage struct {
	Records       int      `json:"records"`
	Datasets      []string `json:"datasets"`
	ULBsCovered   int      `json:"ulbsCovered"`
	ULBsTotal     int      `json:"ulbsTotal"`
	CoveragePct   float64  `json:"coveragePct"`
	Sources       []string `json:"sources"`
	UncoveredULBs []string `json:"uncoveredUlbs"`
}

// GovCoverageSummary computes official-data coverage across the ULB list.
func GovCoverageSummary() GovCoverage {
	recs := GovData()

	covered := map[string]bool{}
	dsSet := map[string]bool{}
	srcSet := map[string]bool{}
	for _, r := range recs {
		covered[r.MunicipalityID] = true
		dsSet[r.Dataset] = true
		srcSet[r.Source] = true
	}

	uncovered := []string{}
	for _, m := range Municipalities {
		if !covered[m.ID] {
			uncovered = append(uncovered, m.ShortName)
		}
	}

	pct := 0.0
	if len(Municipalities) > 0 {
		pct = round(100*float64(len(covered))/float64(len(Municipalities)), 1)
	}

	return GovCoverage{
		Records:       len(recs),
		Datasets:      sortedKeys(dsSet),
		ULBsCovered:   len(covered),
		ULBsTotal:     len(Municipalities),
		CoveragePct:   pct,
		Sources:       sortedKeys(srcSet),
		UncoveredULBs: uncovered,
	}
}

func sortedKeys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}
