// Package model holds the core domain types for Setu360.
package model

// Direction indicates whether a higher or lower raw indicator value is better.
type Direction string

const (
	HigherBetter Direction = "higher_better"
	LowerBetter  Direction = "lower_better"
)

// Provenance records where a data point came from. This drives both the
// confidence interval on composite scores and the trust badges in the UI.
type Provenance string

const (
	// ProvPublished: value transcribed from a published government index/report.
	ProvPublished Provenance = "published"
	// ProvSelfReported: submitted by the ULB itself (signed, but gameable).
	ProvSelfReported Provenance = "self_reported"
	// ProvModelled: representative value calibrated to published national ranges.
	ProvModelled Provenance = "modelled"
	// ProvProxy: derived from an independent signal (satellite, sensor, citizen).
	ProvProxy Provenance = "proxy"
)

// Uncertainty (in score points) contributed by each provenance class.
func (p Provenance) Uncertainty() float64 {
	switch p {
	case ProvPublished:
		return 1.0
	case ProvProxy:
		return 2.0
	case ProvSelfReported:
		return 3.5
	default:
		return 5.0
	}
}

// Sector is a top-level development vertical.
type Sector struct {
	Code   string  `json:"code"`
	Name   string  `json:"name"`
	Weight float64 `json:"weight"` // share of the composite score
	Color  string  `json:"color"`
}

// Indicator defines a single measurable metric, including the goalposts used
// for normalisation (SDG-India-Index style) so scoring stays interpretable.
type Indicator struct {
	Code      string    `json:"code"`
	Name      string    `json:"name"`
	Sector    string    `json:"sector"`
	Unit      string    `json:"unit"`
	Direction Direction `json:"direction"`
	Weight    float64   `json:"weight"` // share within its sector
	// Goalposts: WorstRef scores 0, TargetRef scores 100.
	WorstRef  float64 `json:"worstRef"`
	TargetRef float64 `json:"targetRef"`
	Source    string  `json:"source"`
	// Volatility is the plausible year-on-year movement (in raw units) for this
	// indicator. Used by the anomaly engine to flag improbable jumps.
	Volatility float64 `json:"volatility"`
}

// Municipality is an Urban Local Body.
type Municipality struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	ShortName   string  `json:"shortName"`
	District    string  `json:"district"`
	State       string  `json:"state"`
	ULBType     string  `json:"ulbType"`
	Population  int     `json:"population"`
	PopTier     string  `json:"popTier"`
	Terrain     string  `json:"terrain"`
	BudgetCrore float64 `json:"budgetCrore"`
	Lat         float64 `json:"lat"`
	Lng         float64 `json:"lng"`
	// ServiceScope lists the utilities this ULB actually operates. Peer
	// benchmarking is invalid without normalising for this.
	ServiceScope []string `json:"serviceScope"`
}

// PerCapitaBudget returns annual municipal budget in rupees per resident.
func (m Municipality) PerCapitaBudget() float64 {
	if m.Population == 0 {
		return 0
	}
	return (m.BudgetCrore * 1e7) / float64(m.Population)
}

// Observation is one indicator value for one ULB in one year.
type Observation struct {
	MunicipalityID string     `json:"municipalityId"`
	IndicatorCode  string     `json:"indicatorCode"`
	Year           int        `json:"year"`
	Value          float64    `json:"value"`
	Provenance     Provenance `json:"provenance"`
}

// SchemeFlow tracks central/state scheme money against a ULB and year.
type SchemeFlow struct {
	MunicipalityID string  `json:"municipalityId"`
	Scheme         string  `json:"scheme"`
	Sector         string  `json:"sector"`
	Year           int     `json:"year"`
	ReleasedCrore  float64 `json:"releasedCrore"`
	UtilisedCrore  float64 `json:"utilisedCrore"`
}

// Submission is a signed data upload from a ULB. The signature makes every
// score traceable to a tamper-evident source.
type Submission struct {
	ID             string `json:"id"`
	MunicipalityID string `json:"municipalityId"`
	Year           int    `json:"year"`
	Sector         string `json:"sector"`
	SubmittedAt    string `json:"submittedAt"`
	PayloadJSON    string `json:"payloadJson"`
	PayloadHash    string `json:"payloadHash"`
	Signature      string `json:"signature"`
	PublicKey      string `json:"publicKey"`
	Algorithm      string `json:"algorithm"`
	PQCReady       string `json:"pqcReady"`
	Verified       bool   `json:"verified"`
}
