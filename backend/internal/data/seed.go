package data

import (
	"fmt"
	"hash/fnv"
	"math"
	"sort"

	"setu360/internal/model"
)

// sectorProfile is the seeding control surface: a 2019 starting score and an
// annual score delta per sector per ULB. Values are calibrated so that the
// resulting raw indicator values sit inside published national ranges.
type sectorProfile struct{ base, delta float64 }

var profiles = map[string]map[string]sectorProfile{
	"mh-mcgm": {
		"sanitation": {68, 1.4}, "healthcare": {74, 0.9}, "education": {76, 0.8},
		"infrastructure": {71, 1.1}, "governance": {70, 1.2},
	},
	"mh-pmc": {
		"sanitation": {71, 1.6}, "healthcare": {72, 1.1}, "education": {79, 0.9},
		"infrastructure": {68, 1.3}, "governance": {73, 1.3},
	},
	"mh-nmc-nagpur": {
		"sanitation": {62, 1.5}, "healthcare": {65, 1.0}, "education": {71, 0.8},
		"infrastructure": {61, 1.4}, "governance": {64, 1.1},
	},
	"mh-tmc": {
		"sanitation": {64, 1.7}, "healthcare": {63, 1.2}, "education": {73, 0.7},
		"infrastructure": {63, 1.2}, "governance": {66, 1.4},
	},
	"mh-pcmc": {
		"sanitation": {70, 1.8}, "healthcare": {68, 1.3}, "education": {77, 0.9},
		"infrastructure": {70, 1.5}, "governance": {71, 1.5},
	},
	"mh-nmc-nashik": {
		"sanitation": {66, 1.5}, "healthcare": {62, 1.1}, "education": {74, 0.8},
		"infrastructure": {62, 1.3}, "governance": {63, 1.2},
	},
	"mh-csmc": {
		"sanitation": {48, 1.2}, "healthcare": {55, 0.9}, "education": {66, 0.7},
		"infrastructure": {46, 1.0}, "governance": {52, 0.9},
	},
	"mh-nmmc": {
		"sanitation": {82, 1.9}, "healthcare": {71, 1.2}, "education": {80, 1.0},
		"infrastructure": {76, 1.4}, "governance": {78, 1.6},
	},
	"mh-smc-solapur": {
		"sanitation": {51, 0.9}, "healthcare": {54, 0.6}, "education": {61, -0.9},
		"infrastructure": {49, 0.8}, "governance": {55, 0.7},
	},
	"mh-kmc-kolhapur": {
		"sanitation": {58, 2.6}, "healthcare": {60, 1.3}, "education": {72, 1.1},
		"infrastructure": {57, 1.9}, "governance": {61, 1.8},
	},
	"mh-smkmc-sangli": {
		"sanitation": {53, 1.1}, "healthcare": {56, 0.8}, "education": {68, 0.6},
		"infrastructure": {51, 0.9}, "governance": {57, 0.8},
	},
	"mh-amc-amravati": {
		"sanitation": {55, 1.3}, "healthcare": {57, 0.9}, "education": {69, 0.7},
		"infrastructure": {53, 1.1}, "governance": {58, 1.0},
	},
	"mh-jmc-jalgaon": {
		"sanitation": {49, 1.0}, "healthcare": {52, 0.7}, "education": {65, 0.6},
		"infrastructure": {47, 0.9}, "governance": {53, 0.9},
	},
	"mh-lmc-latur": {
		"sanitation": {47, 0.3}, "healthcare": {50, 0.7}, "education": {63, 0.6},
		"infrastructure": {44, 0.9}, "governance": {51, 0.9},
	},
	"mh-anmc-ahmednagar": {
		"sanitation": {46, 1.1}, "healthcare": {49, 0.6}, "education": {64, 0.5},
		"infrastructure": {45, 0.8}, "governance": {50, 0.8},
	},
	"mh-cmc-chandrapur": {
		"sanitation": {45, 1.0}, "healthcare": {48, 0.6}, "education": {62, 0.5},
		"infrastructure": {43, 0.8}, "governance": {47, 1.4},
	},
	"mh-mc-ratnagiri": {
		"sanitation": {56, 1.4}, "healthcare": {44, 0.8}, "education": {74, 0.7},
		"infrastructure": {52, 1.1}, "governance": {49, 1.0},
	},
	"mh-mc-baramati": {
		"sanitation": {52, 1.2}, "healthcare": {41, 0.7}, "education": {70, 0.6},
		"infrastructure": {48, 1.0}, "governance": {46, 0.9},
	},
	"mh-mc-chiplun": {
		"sanitation": {44, 0.9}, "healthcare": {38, 0.6}, "education": {68, 0.5},
		"infrastructure": {41, 0.8}, "governance": {42, 0.7},
	},
}

// indicatorOverride nudges a single indicator away from its sector average, so
// composite scores can mask real sub-indicator problems (the exact failure mode
// independent EoLI analyses have flagged).
var indicatorOverrides = map[string]map[string]float64{
	"mh-pmc":            {"inf_nrw": -33, "hlt_beds_per_1k": +8},  // Pune: strong composite, poor water loss
	"mh-mcgm":           {"hlt_beds_per_1k": +14, "inf_nrw": -18}, // Mumbai: bed-rich, leaky network
	"mh-nmmc":           {"san_waste_processed": +12},
	"mh-smc-solapur":    {"edu_dropout": -18, "inf_water_hours": -22}, // Solapur: dropout crisis, 2-3 hr supply
	"mh-csmc":           {"inf_water_hours": -26},                     // tanker-dependent supply
	"mh-lmc-latur":      {"inf_water_hours": -30, "san_waste_processed": -14},
	"mh-mc-ratnagiri":   {"hlt_beds_per_1k": -12, "san_d2d_collection": +14},
	"mh-cmc-chandrapur": {"gov_audit_timeliness": +9},
}

// anomalyInjection forces a specific raw value, to demo the anti-gaming engine.
type anomalyInjection struct {
	MunicipalityID string
	IndicatorCode  string
	Year           int
	Value          float64
	Note           string
}

var injections = []anomalyInjection{
	// Implausible single-year jump in a capital-intensive indicator.
	{"mh-csmc", "san_waste_processed", 2024, 91.0, "reported +48pp in one cycle without commissioned capacity"},
	{"mh-csmc", "san_waste_processed", 2025, 93.0, "sustained at implausible level"},
	// Grievance closure reported near-perfect overnight.
	{"mh-jmc-jalgaon", "gov_grievance_sla", 2024, 96.0, "closure rate jumped from 54% to 96%"},
	// Suspiciously flat, zero-variance reporting.
	{"mh-cmc-chandrapur", "gov_online_services", 2021, 44.0, ""},
	{"mh-cmc-chandrapur", "gov_online_services", 2022, 44.0, ""},
	{"mh-cmc-chandrapur", "gov_online_services", 2023, 44.0, ""},
	{"mh-cmc-chandrapur", "gov_online_services", 2024, 44.0, "identical value filed four cycles running"},
	{"mh-cmc-chandrapur", "gov_online_services", 2025, 44.0, ""},
}

// proxyVerified lists indicators a ULB cross-checks against an independent
// signal rather than only self-reporting: IUDX sensor feeds, satellite-derived
// measures, or geotagged citizen reports. Independent corroboration lowers the
// uncertainty band on the resulting score.
var proxyVerified = map[string][]string{
	"mh-nmmc":         {"san_waste_processed", "san_d2d_collection", "inf_water_hours"},
	"mh-pmc":          {"san_waste_processed", "inf_water_hours", "inf_nrw"},
	"mh-pcmc":         {"san_waste_processed", "gov_online_services"},
	"mh-kmc-kolhapur": {"san_d2d_collection", "san_sla_redressal"},
	"mh-mcgm":         {"san_waste_processed", "inf_transit_trips"},
	"mh-tmc":          {"san_d2d_collection"},
}

// ProxyFirstYear is when independent cross-checking came online in the demo data.
const ProxyFirstYear = 2024

// Store is the in-memory dataset. In production this is PostgreSQL + PostGIS;
// keeping it embedded means the demo has zero external dependencies.
type Store struct {
	Municipalities []model.Municipality
	Sectors        []model.Sector
	Indicators     []model.Indicator
	Observations   []model.Observation
	SchemeFlows    []model.SchemeFlow

	obsIndex map[string]model.Observation // munID|indCode|year
}

var store *Store

// Get returns the singleton seeded store.
func Get() *Store {
	if store == nil {
		store = build()
	}
	return store
}

func build() *Store {
	s := &Store{
		Municipalities: Municipalities,
		Sectors:        Sectors,
		Indicators:     Indicators,
		obsIndex:       map[string]model.Observation{},
	}

	for _, m := range Municipalities {
		prof := profiles[m.ID]
		for _, ind := range Indicators {
			sp, ok := prof[ind.Sector]
			if !ok {
				continue
			}
			indOffset := indicatorOverrides[m.ID][ind.Code]
			// Stable pseudo-random spread so each indicator differs from its
			// sector mean in a reproducible way.
			spread := jitter(m.ID+"|"+ind.Code) * 7.0
			for year := FirstYear; year <= LastYear; year++ {
				t := float64(year - FirstYear)
				score := sp.base + sp.delta*t + indOffset + spread
				// Small year-specific wobble; 2020 dips for COVID-hit service delivery.
				score += jitter(fmt.Sprintf("%s|%s|%d", m.ID, ind.Code, year)) * 2.2
				if year == 2020 {
					score -= 3.5
				}
				score = clamp(score, 3, 97)
				val := round(inverseGoalpost(ind, score), precisionFor(ind))
				s.addObs(model.Observation{
					MunicipalityID: m.ID,
					IndicatorCode:  ind.Code,
					Year:           year,
					Value:          val,
					Provenance:     provenanceFor(ind, year),
				})
			}
		}
	}

	for _, inj := range injections {
		ind, ok := IndicatorByCode(inj.IndicatorCode)
		if !ok {
			continue
		}
		s.addObs(model.Observation{
			MunicipalityID: inj.MunicipalityID,
			IndicatorCode:  inj.IndicatorCode,
			Year:           inj.Year,
			Value:          round(inj.Value, precisionFor(ind)),
			Provenance:     model.ProvSelfReported,
		})
	}

	// Upgrade independently corroborated series from self-reported to proxy.
	for munID, codes := range proxyVerified {
		for _, code := range codes {
			for year := ProxyFirstYear; year <= LastYear; year++ {
				key := obsKey(munID, code, year)
				if o, ok := s.obsIndex[key]; ok && o.Provenance == model.ProvSelfReported {
					o.Provenance = model.ProvProxy
					s.obsIndex[key] = o
				}
			}
		}
	}

	s.rebuild()
	s.SchemeFlows = buildSchemeFlows(s)
	return s
}

// ProxySources describes how an indicator is independently corroborated.
func ProxySources(munID, indCode string) string {
	for _, c := range proxyVerified[munID] {
		if c == indCode {
			switch indCode {
			case "san_waste_processed":
				return "Cross-checked against weighbridge telemetry on the IUDX feed"
			case "san_d2d_collection":
				return "Cross-checked against geotagged citizen reports and vehicle GPS traces"
			case "inf_water_hours", "inf_nrw":
				return "Cross-checked against district-metered-area sensor logs"
			case "inf_transit_trips":
				return "Cross-checked against AFCS ticketing records"
			case "gov_online_services":
				return "Cross-checked against NUDM service-catalogue telemetry"
			case "san_sla_redressal":
				return "Cross-checked against citizen reopen-rate on closed complaints"
			default:
				return "Independently corroborated"
			}
		}
	}
	return ""
}

func (s *Store) addObs(o model.Observation) {
	key := obsKey(o.MunicipalityID, o.IndicatorCode, o.Year)
	if _, exists := s.obsIndex[key]; !exists {
		s.Observations = append(s.Observations, o)
	}
	s.obsIndex[key] = o
}

// rebuild flattens the index back into a sorted slice so injections replace
// generated values rather than duplicating them.
func (s *Store) rebuild() {
	out := make([]model.Observation, 0, len(s.obsIndex))
	for _, o := range s.obsIndex {
		out = append(out, o)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].MunicipalityID != out[j].MunicipalityID {
			return out[i].MunicipalityID < out[j].MunicipalityID
		}
		if out[i].IndicatorCode != out[j].IndicatorCode {
			return out[i].IndicatorCode < out[j].IndicatorCode
		}
		return out[i].Year < out[j].Year
	})
	s.Observations = out
}

// Value returns a single observation.
func (s *Store) Value(munID, indCode string, year int) (model.Observation, bool) {
	o, ok := s.obsIndex[obsKey(munID, indCode, year)]
	return o, ok
}

// Series returns the full time series for one ULB + indicator, year ascending.
func (s *Store) Series(munID, indCode string) []model.Observation {
	out := []model.Observation{}
	for y := FirstYear; y <= LastYear; y++ {
		if o, ok := s.Value(munID, indCode, y); ok {
			out = append(out, o)
		}
	}
	return out
}

// InjectionNote exposes the seeded ground truth for the anomaly demo.
func InjectionNote(munID, indCode string, year int) string {
	for _, inj := range injections {
		if inj.MunicipalityID == munID && inj.IndicatorCode == indCode && inj.Year == year {
			return inj.Note
		}
	}
	return ""
}

// ---------- scheme money ----------

// buildSchemeFlows creates fund releases scaled to population, with two
// deliberate stories: Kolhapur converts modest money into big gains, Latur
// spends heavily on sanitation with flat outcomes.
func buildSchemeFlows(s *Store) []model.SchemeFlow {
	out := []model.SchemeFlow{}
	intensity := map[string]map[string]float64{
		"mh-kmc-kolhapur": {"SBM-U 2.0": 0.55, "AMRUT 2.0": 0.6},
		"mh-lmc-latur":    {"SBM-U 2.0": 2.4, "AMRUT 2.0": 1.9},
		"mh-csmc":         {"SBM-U 2.0": 1.8},
		"mh-smc-solapur":  {"Samagra Shiksha": 1.4},
	}
	for _, m := range Municipalities {
		popL := float64(m.Population) / 100000.0
		for scheme, sector := range Schemes {
			// Smart Cities Mission only ever covered selected corporations.
			if scheme == "Smart Cities Mission" && m.ULBType != "Municipal Corporation" {
				continue
			}
			base := popL * schemeRate(scheme) * (0.85 + 0.3*jitter(m.ID+scheme))
			if f, ok := intensity[m.ID][scheme]; ok {
				base *= f
			}
			for year := FirstYear; year <= LastYear; year++ {
				released := round(base*(0.9+0.06*float64(year-FirstYear)), 2)
				utilRate := 0.55 + 0.35*normUnit(m.ID+scheme+"util")
				if m.ID == "mh-lmc-latur" {
					utilRate = math.Min(0.97, utilRate+0.2) // money spent, outcomes flat
				}
				out = append(out, model.SchemeFlow{
					MunicipalityID: m.ID,
					Scheme:         scheme,
					Sector:         sector,
					Year:           year,
					ReleasedCrore:  released,
					UtilisedCrore:  round(released*utilRate, 2),
				})
			}
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].MunicipalityID != out[j].MunicipalityID {
			return out[i].MunicipalityID < out[j].MunicipalityID
		}
		if out[i].Scheme != out[j].Scheme {
			return out[i].Scheme < out[j].Scheme
		}
		return out[i].Year < out[j].Year
	})
	return out
}

func schemeRate(scheme string) float64 {
	switch scheme {
	case "SBM-U 2.0":
		return 3.2
	case "AMRUT 2.0":
		return 5.6
	case "Smart Cities Mission":
		return 7.4
	case "NUHM":
		return 2.1
	default:
		return 1.8
	}
}

// ---------- helpers ----------

func obsKey(munID, indCode string, year int) string {
	return fmt.Sprintf("%s|%s|%d", munID, indCode, year)
}

// Goalpost normalises a raw value to 0-100 against the indicator's reference
// band. Works for both directions because TargetRef < WorstRef when lower is
// better.
func Goalpost(ind model.Indicator, value float64) float64 {
	span := ind.TargetRef - ind.WorstRef
	if span == 0 {
		return 0
	}
	return clamp(100*(value-ind.WorstRef)/span, 0, 100)
}

func inverseGoalpost(ind model.Indicator, score float64) float64 {
	return ind.WorstRef + (score/100)*(ind.TargetRef-ind.WorstRef)
}

func provenanceFor(ind model.Indicator, year int) model.Provenance {
	if ind.Code == "edu_literacy" && year >= 2022 {
		return model.ProvModelled // no Census since 2011; NSO estimates only
	}
	switch {
	case year <= 2021:
		return model.ProvPublished
	case year <= 2023:
		if ind.Sector == "sanitation" {
			return model.ProvPublished // Swachh Survekshan runs annually
		}
		return model.ProvSelfReported
	default:
		return model.ProvSelfReported
	}
}

func precisionFor(ind model.Indicator) int {
	switch ind.Unit {
	case "trips/yr":
		return 0
	case "beds/1k", "per 100k":
		return 2
	default:
		return 1
	}
}

// jitter returns a deterministic value in [-1, 1] from a string key.
func jitter(key string) float64 { return normUnit(key)*2 - 1 }

// normUnit returns a deterministic value in [0, 1) from a string key.
func normUnit(key string) float64 {
	h := fnv.New64a()
	_, _ = h.Write([]byte(key))
	return float64(h.Sum64()%100000) / 100000.0
}

func clamp(v, lo, hi float64) float64 { return math.Max(lo, math.Min(hi, v)) }

func round(v float64, places int) float64 {
	p := math.Pow(10, float64(places))
	return math.Round(v*p) / p
}
