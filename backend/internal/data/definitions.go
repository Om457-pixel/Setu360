package data

import "setu360/internal/model"

// FirstYear / LastYear bound the seeded time series.
const (
	FirstYear = 2019
	LastYear  = 2025
)

// Sectors are the five development verticals, weighted into the composite.
// Weights mirror the emphasis of MoHUA's Municipal Performance Index verticals.
var Sectors = []model.Sector{
	{Code: "sanitation", Name: "Sanitation & Waste", Weight: 0.22, Color: "#0ea5e9"},
	{Code: "healthcare", Name: "Healthcare Access", Weight: 0.20, Color: "#ef4444"},
	{Code: "education", Name: "Education", Weight: 0.18, Color: "#a855f7"},
	{Code: "infrastructure", Name: "Urban Infrastructure", Weight: 0.22, Color: "#f59e0b"},
	{Code: "governance", Name: "Governance & Finance", Weight: 0.18, Color: "#22c55e"},
}

// Indicators define the measurable metrics. WorstRef/TargetRef are the
// goalposts: normalisation is linear between them, so every score is
// reproducible by hand — no black box.
var Indicators = []model.Indicator{
	// ---------------- Sanitation ----------------
	{Code: "san_d2d_collection", Name: "Door-to-door waste collection coverage", Sector: "sanitation", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 40, TargetRef: 100, Source: "Swachh Survekshan / SBM-U MIS", Volatility: 6},
	{Code: "san_waste_processed", Name: "Municipal solid waste scientifically processed", Sector: "sanitation", Unit: "%", Direction: model.HigherBetter, Weight: 0.25, WorstRef: 5, TargetRef: 100, Source: "Swachh Survekshan / SBM-U MIS", Volatility: 8},
	{Code: "san_sewerage_cov", Name: "Sewerage network coverage", Sector: "sanitation", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 20, TargetRef: 100, Source: "AMRUT SLB / MPI", Volatility: 5},
	{Code: "san_sewage_treated", Name: "Sewage treated against generated", Sector: "sanitation", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 10, TargetRef: 100, Source: "CPCB / AMRUT SLB", Volatility: 6},
	{Code: "san_sla_redressal", Name: "Sanitation grievances closed within SLA", Sector: "sanitation", Unit: "%", Direction: model.HigherBetter, Weight: 0.15, WorstRef: 30, TargetRef: 98, Source: "ULB grievance portal", Volatility: 7},

	// ---------------- Healthcare ----------------
	{Code: "hlt_beds_per_1k", Name: "Hospital beds per 1,000 population", Sector: "healthcare", Unit: "beds/1k", Direction: model.HigherBetter, Weight: 0.25, WorstRef: 0.3, TargetRef: 3.0, Source: "NHM HMIS / EoLI", Volatility: 0.15},
	{Code: "hlt_doctors_per_10k", Name: "Doctors per 10,000 population", Sector: "healthcare", Unit: "per 10k", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 3, TargetRef: 25, Source: "NHM HMIS", Volatility: 1.2},
	{Code: "hlt_imr", Name: "Infant mortality rate", Sector: "healthcare", Unit: "per 1,000 births", Direction: model.LowerBetter, Weight: 0.20, WorstRef: 45, TargetRef: 8, Source: "SRS / CRS urban", Volatility: 2.5},
	{Code: "hlt_immunisation", Name: "Full immunisation coverage (12-23 months)", Sector: "healthcare", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 55, TargetRef: 100, Source: "NFHS / HMIS", Volatility: 4},
	{Code: "hlt_uphc_per_100k", Name: "Urban primary health centres per 100,000", Sector: "healthcare", Unit: "per 100k", Direction: model.HigherBetter, Weight: 0.15, WorstRef: 0.2, TargetRef: 2.0, Source: "NUHM", Volatility: 0.12},

	// ---------------- Education ----------------
	{Code: "edu_literacy", Name: "Literacy rate", Sector: "education", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 60, TargetRef: 100, Source: "Census / NSO", Volatility: 1.2},
	{Code: "edu_ptr", Name: "Pupil-teacher ratio (municipal schools)", Sector: "education", Unit: "ratio", Direction: model.LowerBetter, Weight: 0.20, WorstRef: 60, TargetRef: 20, Source: "UDISE+", Volatility: 2.5},
	{Code: "edu_dropout", Name: "Secondary school dropout rate", Sector: "education", Unit: "%", Direction: model.LowerBetter, Weight: 0.25, WorstRef: 25, TargetRef: 0, Source: "UDISE+", Volatility: 1.8},
	{Code: "edu_digital", Name: "Schools with functional digital classroom", Sector: "education", Unit: "%", Direction: model.HigherBetter, Weight: 0.15, WorstRef: 5, TargetRef: 100, Source: "UDISE+ / ULB education dept", Volatility: 9},
	{Code: "edu_transition", Name: "Elementary to secondary transition rate", Sector: "education", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 60, TargetRef: 100, Source: "UDISE+", Volatility: 3},

	// ---------------- Infrastructure ----------------
	{Code: "inf_piped_water", Name: "Households with metered piped water", Sector: "infrastructure", Unit: "%", Direction: model.HigherBetter, Weight: 0.22, WorstRef: 40, TargetRef: 100, Source: "AMRUT SLB", Volatility: 5},
	{Code: "inf_water_hours", Name: "Average water supply duration", Sector: "infrastructure", Unit: "hours/day", Direction: model.HigherBetter, Weight: 0.18, WorstRef: 1, TargetRef: 24, Source: "AMRUT SLB", Volatility: 1.5},
	{Code: "inf_nrw", Name: "Non-revenue water", Sector: "infrastructure", Unit: "%", Direction: model.LowerBetter, Weight: 0.20, WorstRef: 60, TargetRef: 15, Source: "AMRUT SLB / MPI", Volatility: 4},
	{Code: "inf_paved_roads", Name: "Surfaced share of road network", Sector: "infrastructure", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 45, TargetRef: 100, Source: "ULB PWD returns", Volatility: 4},
	{Code: "inf_transit_trips", Name: "Public transport trips per capita", Sector: "infrastructure", Unit: "trips/yr", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 5, TargetRef: 180, Source: "State transport undertaking", Volatility: 12},

	// ---------------- Governance ----------------
	{Code: "gov_own_revenue", Name: "Own revenue share of total receipts", Sector: "governance", Unit: "%", Direction: model.HigherBetter, Weight: 0.22, WorstRef: 10, TargetRef: 80, Source: "ULB annual accounts", Volatility: 4},
	{Code: "gov_capex_util", Name: "Capital budget utilisation", Sector: "governance", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 25, TargetRef: 95, Source: "ULB annual accounts", Volatility: 8},
	{Code: "gov_online_services", Name: "Citizen services available fully online", Sector: "governance", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 5, TargetRef: 100, Source: "NUDM / ULB portal", Volatility: 10},
	{Code: "gov_grievance_sla", Name: "Grievances closed within SLA (all departments)", Sector: "governance", Unit: "%", Direction: model.HigherBetter, Weight: 0.20, WorstRef: 25, TargetRef: 95, Source: "ULB grievance portal", Volatility: 8},
	{Code: "gov_audit_timeliness", Name: "Accounts audited within 9 months of FY close", Sector: "governance", Unit: "score /10", Direction: model.HigherBetter, Weight: 0.18, WorstRef: 0, TargetRef: 10, Source: "Directorate of Local Fund Audit", Volatility: 1.2},
}

// Municipalities: 14 Maharashtra ULBs spanning four population tiers and three
// terrain zones, so peer-cohort normalisation has something real to do.
// Population figures are Census 2011; budgets are indicative annual outlays.
var Municipalities = []model.Municipality{
	{ID: "mh-mcgm", Name: "Municipal Corporation of Greater Mumbai", ShortName: "Mumbai", District: "Mumbai", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 12442373, PopTier: "Million+", Terrain: "Coastal", BudgetCrore: 52619, Lat: 19.0760, Lng: 72.8777, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-pmc", Name: "Pune Municipal Corporation", ShortName: "Pune", District: "Pune", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 3124458, PopTier: "Million+", Terrain: "Plateau", BudgetCrore: 9515, Lat: 18.5204, Lng: 73.8567, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-nmc-nagpur", Name: "Nagpur Municipal Corporation", ShortName: "Nagpur", District: "Nagpur", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 2405421, PopTier: "Million+", Terrain: "Plateau", BudgetCrore: 3300, Lat: 21.1458, Lng: 79.0882, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-tmc", Name: "Thane Municipal Corporation", ShortName: "Thane", District: "Thane", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 1818872, PopTier: "Million+", Terrain: "Coastal", BudgetCrore: 4560, Lat: 19.2183, Lng: 72.9781, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-pcmc", Name: "Pimpri-Chinchwad Municipal Corporation", ShortName: "Pimpri-Chinchwad", District: "Pune", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 1729359, PopTier: "Million+", Terrain: "Plateau", BudgetCrore: 5900, Lat: 18.6279, Lng: 73.8009, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-nmc-nashik", Name: "Nashik Municipal Corporation", ShortName: "Nashik", District: "Nashik", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 1486053, PopTier: "Million+", Terrain: "Plateau", BudgetCrore: 2200, Lat: 19.9975, Lng: 73.7898, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-csmc", Name: "Chhatrapati Sambhajinagar Municipal Corporation", ShortName: "Ch. Sambhajinagar", District: "Chhatrapati Sambhajinagar", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 1175116, PopTier: "Million+", Terrain: "Plateau", BudgetCrore: 1100, Lat: 19.8762, Lng: 75.3433, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "health", "education"}},
	{ID: "mh-nmmc", Name: "Navi Mumbai Municipal Corporation", ShortName: "Navi Mumbai", District: "Thane", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 1119477, PopTier: "Million+", Terrain: "Coastal", BudgetCrore: 4210, Lat: 19.0330, Lng: 73.0297, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-smc-solapur", Name: "Solapur Municipal Corporation", ShortName: "Solapur", District: "Solapur", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 951558, PopTier: "5-10 Lakh", Terrain: "Plateau", BudgetCrore: 810, Lat: 17.6599, Lng: 75.9064, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "health", "education"}},
	{ID: "mh-kmc-kolhapur", Name: "Kolhapur Municipal Corporation", ShortName: "Kolhapur", District: "Kolhapur", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 549283, PopTier: "5-10 Lakh", Terrain: "Plateau", BudgetCrore: 705, Lat: 16.7050, Lng: 74.2433, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "transit", "health", "education"}},
	{ID: "mh-smkmc-sangli", Name: "Sangli-Miraj-Kupwad Municipal Corporation", ShortName: "Sangli-Miraj-Kupwad", District: "Sangli", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 502697, PopTier: "5-10 Lakh", Terrain: "Plateau", BudgetCrore: 455, Lat: 16.8524, Lng: 74.5815, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "health"}},
	{ID: "mh-amc-amravati", Name: "Amravati Municipal Corporation", ShortName: "Amravati", District: "Amravati", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 647057, PopTier: "5-10 Lakh", Terrain: "Plateau", BudgetCrore: 560, Lat: 20.9374, Lng: 77.7796, ServiceScope: []string{"water", "sewerage", "solid_waste", "roads", "health", "education"}},
	{ID: "mh-jmc-jalgaon", Name: "Jalgaon Municipal Corporation", ShortName: "Jalgaon", District: "Jalgaon", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 460468, PopTier: "1-5 Lakh", Terrain: "Plateau", BudgetCrore: 390, Lat: 21.0077, Lng: 75.5626, ServiceScope: []string{"water", "solid_waste", "roads", "health", "education"}},
	{ID: "mh-lmc-latur", Name: "Latur Municipal Corporation", ShortName: "Latur", District: "Latur", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 382754, PopTier: "1-5 Lakh", Terrain: "Drought-prone", BudgetCrore: 352, Lat: 18.4088, Lng: 76.5604, ServiceScope: []string{"water", "solid_waste", "roads", "health"}},
	{ID: "mh-anmc-ahmednagar", Name: "Ahilyanagar Municipal Corporation", ShortName: "Ahilyanagar", District: "Ahilyanagar", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 350905, PopTier: "1-5 Lakh", Terrain: "Drought-prone", BudgetCrore: 320, Lat: 19.0948, Lng: 74.7480, ServiceScope: []string{"water", "solid_waste", "roads", "health"}},
	{ID: "mh-cmc-chandrapur", Name: "Chandrapur Municipal Corporation", ShortName: "Chandrapur", District: "Chandrapur", State: "Maharashtra", ULBType: "Municipal Corporation", Population: 321036, PopTier: "1-5 Lakh", Terrain: "Plateau", BudgetCrore: 298, Lat: 19.9615, Lng: 79.2961, ServiceScope: []string{"water", "solid_waste", "roads", "health"}},
	{ID: "mh-mc-ratnagiri", Name: "Ratnagiri Municipal Council", ShortName: "Ratnagiri", District: "Ratnagiri", State: "Maharashtra", ULBType: "Municipal Council", Population: 76239, PopTier: "Below 1 Lakh", Terrain: "Coastal", BudgetCrore: 92, Lat: 16.9902, Lng: 73.3120, ServiceScope: []string{"water", "solid_waste", "roads"}},
	{ID: "mh-mc-baramati", Name: "Baramati Municipal Council", ShortName: "Baramati", District: "Pune", State: "Maharashtra", ULBType: "Municipal Council", Population: 54415, PopTier: "Below 1 Lakh", Terrain: "Plateau", BudgetCrore: 71, Lat: 18.1514, Lng: 74.5815, ServiceScope: []string{"water", "solid_waste", "roads"}},
	{ID: "mh-mc-chiplun", Name: "Chiplun Municipal Council", ShortName: "Chiplun", District: "Ratnagiri", State: "Maharashtra", ULBType: "Municipal Council", Population: 57109, PopTier: "Below 1 Lakh", Terrain: "Coastal", BudgetCrore: 62, Lat: 17.5299, Lng: 73.5190, ServiceScope: []string{"water", "solid_waste", "roads"}},
}

// PopTiers in descending size order. Peer cohorts are formed on these.
var PopTiers = []string{"Million+", "5-10 Lakh", "1-5 Lakh", "Below 1 Lakh"}

// Schemes tracked by the fund-to-outcome engine.
var Schemes = map[string]string{
	"SBM-U 2.0":            "sanitation",
	"AMRUT 2.0":            "infrastructure",
	"Smart Cities Mission": "governance",
	"NUHM":                 "healthcare",
	"Samagra Shiksha":      "education",
}

// SectorByCode indexes sectors for quick lookup.
func SectorByCode(code string) (model.Sector, bool) {
	for _, s := range Sectors {
		if s.Code == code {
			return s, true
		}
	}
	return model.Sector{}, false
}

// IndicatorByCode indexes indicators for quick lookup.
func IndicatorByCode(code string) (model.Indicator, bool) {
	for _, i := range Indicators {
		if i.Code == code {
			return i, true
		}
	}
	return model.Indicator{}, false
}

// IndicatorsBySector returns all indicators belonging to a sector.
func IndicatorsBySector(sector string) []model.Indicator {
	out := []model.Indicator{}
	for _, i := range Indicators {
		if i.Sector == sector {
			out = append(out, i)
		}
	}
	return out
}

// MunicipalityByID looks up a ULB.
func MunicipalityByID(id string) (model.Municipality, bool) {
	for _, m := range Municipalities {
		if m.ID == id {
			return m, true
		}
	}
	return model.Municipality{}, false
}
