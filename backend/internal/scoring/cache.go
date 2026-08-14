package scoring

import (
	"fmt"
	"sync"

	"setu360/internal/data"
	"setu360/internal/model"
)

// The seeded dataset is immutable once built, so every derived score is a pure
// function of it. Ranking is inherently nested — ranking one ULB means scoring
// its whole cohort, and the leaderboard does that for every ULB — so without
// memoisation the same composite is recomputed thousands of times per request.
// Everything below is precomputed once, then read-only.

type compositeValue struct {
	Score float64
	Band  float64
}

type cacheSet struct {
	indicatorWeights map[string]map[string]float64 // munID -> indicator -> weight
	sectorWeights    map[string]map[string]float64 // munID -> sector -> weight
	sectorScores     map[string]float64            // "munID|sector|year"
	composites       map[string]compositeValue     // "munID|year"
	cohorts          map[string][]model.Municipality
}

var (
	cacheOnce sync.Once
	cache     *cacheSet
)

func caches() *cacheSet {
	cacheOnce.Do(func() {
		c := &cacheSet{
			indicatorWeights: map[string]map[string]float64{},
			sectorWeights:    map[string]map[string]float64{},
			sectorScores:     map[string]float64{},
			composites:       map[string]compositeValue{},
			cohorts:          map[string][]model.Municipality{},
		}

		for _, m := range data.Municipalities {
			c.indicatorWeights[m.ID] = computeApplicableIndicators(m)
		}
		for _, m := range data.Municipalities {
			c.sectorWeights[m.ID] = computeSectorWeights(m, c.indicatorWeights[m.ID])
		}
		for _, m := range data.Municipalities {
			for _, sec := range data.Sectors {
				for year := data.FirstYear; year <= data.LastYear; year++ {
					c.sectorScores[scoreKey(m.ID, sec.Code, year)] =
						computeSectorScore(m, sec.Code, year, c.indicatorWeights[m.ID])
				}
			}
		}
		for _, m := range data.Municipalities {
			for year := data.FirstYear; year <= data.LastYear; year++ {
				score, band := computeComposite(m, year, c)
				c.composites[compositeKey(m.ID, year)] = compositeValue{score, band}
			}
		}
		for _, m := range data.Municipalities {
			c.cohorts[m.ID] = computeCohort(m)
		}

		cache = c
	})
	return cache
}

func scoreKey(munID, sector string, year int) string {
	return fmt.Sprintf("%s|%s|%d", munID, sector, year)
}

func compositeKey(munID string, year int) string {
	return fmt.Sprintf("%s|%d", munID, year)
}

// ---------- raw computations (called once each, at warm-up) ----------

func computeApplicableIndicators(m model.Municipality) map[string]float64 {
	scope := map[string]bool{}
	for _, s := range m.ServiceScope {
		scope[s] = true
	}
	weights := map[string]float64{}
	for _, sec := range data.Sectors {
		total := 0.0
		applicable := []model.Indicator{}
		for _, ind := range data.IndicatorsBySector(sec.Code) {
			if svc, needs := serviceForIndicator[ind.Code]; needs && !scope[svc] {
				continue
			}
			applicable = append(applicable, ind)
			total += ind.Weight
		}
		for _, ind := range applicable {
			weights[ind.Code] = ind.Weight / total
		}
	}
	return weights
}

func computeSectorWeights(m model.Municipality, iw map[string]float64) map[string]float64 {
	out := map[string]float64{}
	total := 0.0
	for _, sec := range data.Sectors {
		has := false
		for _, ind := range data.IndicatorsBySector(sec.Code) {
			if _, ok := iw[ind.Code]; ok {
				has = true
				break
			}
		}
		if has {
			out[sec.Code] = sec.Weight
			total += sec.Weight
		}
	}
	for k := range out {
		out[k] /= total
	}
	return out
}

func computeSectorScore(m model.Municipality, sector string, year int, iw map[string]float64) float64 {
	st := data.Get()
	sum, wsum := 0.0, 0.0
	for _, ind := range data.IndicatorsBySector(sector) {
		w, ok := iw[ind.Code]
		if !ok {
			continue
		}
		obs, ok := st.Value(m.ID, ind.Code, year)
		if !ok {
			continue
		}
		sum += data.Goalpost(ind, obs.Value) * w
		wsum += w
	}
	if wsum == 0 {
		return 0
	}
	return sum / wsum
}

func computeComposite(m model.Municipality, year int, c *cacheSet) (float64, float64) {
	sw := c.sectorWeights[m.ID]
	iw := c.indicatorWeights[m.ID]
	st := data.Get()
	composite, band := 0.0, 0.0
	for sec, weight := range sw {
		composite += c.sectorScores[scoreKey(m.ID, sec, year)] * weight
		for _, ind := range data.IndicatorsBySector(sec) {
			w, ok := iw[ind.Code]
			if !ok {
				continue
			}
			if obs, ok := st.Value(m.ID, ind.Code, year); ok {
				band += weight * w * obs.Provenance.Uncertainty()
			}
		}
	}
	return round1(composite), round1(band)
}

func computeCohort(m model.Municipality) []model.Municipality {
	out := []model.Municipality{}
	for _, other := range data.Municipalities {
		if other.PopTier == m.PopTier && other.State == m.State {
			out = append(out, other)
		}
	}
	return out
}
