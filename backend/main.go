// Setu360 API — AI-enabled municipal development benchmarking.
//
// Single Go binary: ingestion-ready store, scoring, anomaly screening,
// forecasting, fund correlation, signed-submission verification, NL copilot and
// policy-brief generation. No external services required to run the prototype.
package main

import (
	"log"
	"net"
	"os"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"

	"setu360/internal/anomaly"
	"setu360/internal/copilot"
	"setu360/internal/data"
	"setu360/internal/forecast"
	"setu360/internal/funds"
	"setu360/internal/integrity"
	"setu360/internal/report"
	"setu360/internal/scoring"
)

func main() {
	app := fiber.New(fiber.Config{
		AppName:               "Setu360 API",
		DisableStartupMessage: true,
	})
	app.Use(recover.New())
	app.Use(logger.New(logger.Config{Format: "${time} ${status} ${latency} ${method} ${path}\n"}))
	app.Use(cors.New(cors.Config{
		AllowOrigins: "*",
		AllowMethods: "GET,POST,OPTIONS",
		AllowHeaders: "Content-Type",
	}))

	api := app.Group("/api")

	api.Get("/health", func(c *fiber.Ctx) error {
		st := data.Get()
		return c.JSON(fiber.Map{
			"status":       "ok",
			"service":      "setu360-api",
			"ulbs":         len(st.Municipalities),
			"indicators":   len(st.Indicators),
			"observations": len(st.Observations),
			"years":        []int{data.FirstYear, data.LastYear},
			"llmCopilot":   copilot.LLMEnabled(),
		})
	})

	api.Get("/meta", handleMeta)
	api.Get("/overview", handleOverview)
	api.Get("/state-trend", handleStateTrend)
	api.Get("/municipalities", handleMunicipalities)
	api.Get("/municipalities/:id", handleMunicipality)
	api.Get("/leaderboard", handleLeaderboard)
	api.Post("/compare", handleCompare)
	api.Get("/trends/:id", handleTrends)
	api.Get("/forecast/:id", handleForecast)
	api.Get("/early-warnings", func(c *fiber.Ctx) error { return c.JSON(forecast.EarlyWarnings()) })
	api.Get("/anomalies", handleAnomalies)
	api.Get("/funds", func(c *fiber.Ctx) error { return c.JSON(funds.Analyse()) })
	api.Get("/geojson", handleGeoJSON)
	api.Get("/integrity/submissions", handleSubmissions)
	api.Get("/integrity/stats", func(c *fiber.Ctx) error { return c.JSON(integrity.Stats()) })
	api.Post("/integrity/verify", handleVerify)
	api.Get("/copilot/suggestions", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"suggestions": copilot.Suggestions(), "llmNarration": copilot.LLMEnabled()})
	})
	api.Post("/copilot", handleCopilot)
	api.Get("/report/:id", handleReportJSON)
	api.Get("/report/:id/html", handleReportHTML)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	// Warm the derived caches before accepting traffic, so the first dashboard
	// load is as fast as the second.
	st := data.Get()
	warmStart := time.Now()
	scoring.Leaderboard(data.LastYear, "", "")
	anomaly.Scan()
	funds.Analyse()
	forecast.EarlyWarnings()
	log.Printf("Setu360 engines warmed in %s", time.Since(warmStart).Round(time.Millisecond))

	// Bind before announcing success. Claiming to listen and then failing hides
	// the actual error, which is nearly always "this port is already taken".
	// "tcp4" deliberately, not "tcp": on Windows a dual-stack [::] bind can
	// succeed alongside an existing 0.0.0.0 bind on the same port, leaving two
	// servers sharing it with nondeterministic routing. tcp4 fails loudly.
	ln, err := net.Listen("tcp4", ":"+port)
	if err != nil {
		log.Printf("Setu360 could not bind port %s: %v", port, err)
		log.Printf("Another Setu360 instance is probably already running on that port.")
		log.Printf("  Check:  Get-NetTCPConnection -LocalPort %s -State Listen", port)
		log.Printf("  Then either stop that process, or run this one elsewhere:")
		log.Fatalf("          $env:PORT=8788; go run .")
	}

	log.Printf("Setu360 API listening on http://localhost:%s/api — %d ULBs, %d indicators, %d observations, LLM copilot: %v",
		port, len(st.Municipalities), len(st.Indicators), len(st.Observations), copilot.LLMEnabled())

	if err := app.Listener(ln); err != nil {
		log.Fatalf("Setu360 server stopped: %v", err)
	}
}

// ---------- handlers ----------

func yearParam(c *fiber.Ctx) int {
	y, err := strconv.Atoi(c.Query("year"))
	if err != nil || y < data.FirstYear || y > data.LastYear {
		return data.LastYear
	}
	return y
}

func handleMeta(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{
		"sectors":    data.Sectors,
		"indicators": data.Indicators,
		"popTiers":   data.PopTiers,
		"schemes":    data.Schemes,
		"firstYear":  data.FirstYear,
		"lastYear":   data.LastYear,
		"signing": fiber.Map{
			"algorithm": integrity.Algorithm,
			"pqcTarget": integrity.PQCTarget,
		},
		"methodology": fiber.Map{
			"normalisation":     "Goalpost normalisation: each indicator maps linearly to 0-100 between a published worst-case reference and a policy target, so any score is reproducible by hand.",
			"scopeNormalisation": "A ULB is never scored on a utility it does not operate; indicator weights are renormalised over the services it actually runs.",
			"peerCohorts":       "Ranks are computed inside a state + population-tier cohort. Peer-normalised index has cohort mean 50, SD 15.",
			"uncertainty":       "The score band is the weight-weighted sum of per-observation provenance uncertainty (published 1.5, proxy 3.0, self-reported 5.0, modelled 6.5 points).",
			"explainability":    "Composite gap is attributed to indicators by points forgone = (100 - indicator score) x indicator weight x sector weight.",
		},
		"provenanceNote": "Prototype dataset: 19 Maharashtra ULBs, 2019-2025, calibrated to published MoHUA EoLI/MPI, Swachh Survekshan, AMRUT SLB, UDISE+ and NHM HMIS ranges. Not a substitute for the official index.",
	})
}

func handleOverview(c *fiber.Ctx) error {
	year := yearParam(c)
	rows := scoring.Leaderboard(year, "", "")
	flags := anomaly.Scan()
	warnings := forecast.EarlyWarnings()

	sectorSummary := []fiber.Map{}
	for _, sec := range data.Sectors {
		sectorSummary = append(sectorSummary, fiber.Map{
			"code":        sec.Code,
			"name":        sec.Name,
			"color":       sec.Color,
			"weight":      sec.Weight,
			"stateMedian": scoring.StateMedianSector(sec.Code, year),
			"prevMedian":  scoring.StateMedianSector(sec.Code, year-1),
		})
	}

	cohorts := []fiber.Map{}
	for _, tier := range data.PopTiers {
		tierRows := scoring.Leaderboard(year, "", tier)
		if len(tierRows) == 0 {
			continue
		}
		sum := 0.0
		for _, r := range tierRows {
			sum += r.Score
		}
		cohorts = append(cohorts, fiber.Map{
			"popTier": tier,
			"size":    len(tierRows),
			"mean":    round1(sum / float64(len(tierRows))),
			"leader":  tierRows[0].Municipality.ShortName,
			"lowest":  tierRows[len(tierRows)-1].Municipality.ShortName,
		})
	}

	// Current cycle and whole window are both reported: the newest cycle is
	// always self-reported until the official index catches up, so a
	// current-year "published share" on its own reads as a failure.
	cycle := scoring.DataQuality{}
	for _, m := range data.Municipalities {
		as, _ := scoring.Assess(m.ID, year)
		cycle.Total += as.DataQuality.Total
		cycle.Published += as.DataQuality.Published
		cycle.Proxy += as.DataQuality.Proxy
		cycle.SelfReported += as.DataQuality.SelfReported
		cycle.Modelled += as.DataQuality.Modelled
	}
	cycle.Corroborated = cycle.Published + cycle.Proxy
	if cycle.Total > 0 {
		cycle.PublishedShare = round1(100 * float64(cycle.Published) / float64(cycle.Total))
		cycle.CorroboratedShare = round1(100 * float64(cycle.Corroborated) / float64(cycle.Total))
	}
	window := scoring.DataQualityWindow()

	return c.JSON(fiber.Map{
		"year":          year,
		"state":         "Maharashtra",
		"ulbCount":      len(rows),
		"stateMedian":   scoring.StateMedianComposite(year),
		"leader":        rows[0],
		"lowest":        rows[len(rows)-1],
		"leaderboard":   rows,
		"sectors":       sectorSummary,
		"cohorts":       cohorts,
		"anomalies":     anomaly.Summarise(flags),
		"earlyWarnings": len(warnings),
		"topWarnings":   head(warnings, 3),
		"integrity":     integrity.Stats(),
		"dataQuality": fiber.Map{
			"observations": len(data.Get().Observations),
			"cycle":        cycle,
			"window":       window,
			// Retained for compatibility with the current dashboard cards.
			"published":      window.Published,
			"total":          window.Total,
			"publishedShare": window.PublishedShare,
		},
	})
}

// handleStateTrend returns the state-wide median composite and sector medians
// per year, which is what the dashboard's headline chart plots.
func handleStateTrend(c *fiber.Ctx) error {
	series := []fiber.Map{}
	for y := data.FirstYear; y <= data.LastYear; y++ {
		row := fiber.Map{
			"year":      y,
			"composite": scoring.StateMedianComposite(y),
		}
		for _, sec := range data.Sectors {
			row[sec.Code] = scoring.StateMedianSector(sec.Code, y)
		}
		series = append(series, row)
	}
	return c.JSON(fiber.Map{"series": series, "sectors": data.Sectors})
}

func handleMunicipalities(c *fiber.Ctx) error {
	year := yearParam(c)
	out := []fiber.Map{}
	for _, m := range data.Municipalities {
		score, band := scoring.CompositeAt(m, year)
		out = append(out, fiber.Map{
			"municipality": m,
			"composite":    score,
			"uncertainty":  band,
			"perCapita":    round1(m.PerCapitaBudget()),
		})
	}
	return c.JSON(out)
}

func handleMunicipality(c *fiber.Ctx) error {
	year := yearParam(c)
	as, ok := scoring.Assess(c.Params("id"), year)
	if !ok {
		return fiber.NewError(fiber.StatusNotFound, "ULB not found")
	}
	fc, _ := forecast.Project(as.Municipality.ID, "")
	return c.JSON(fiber.Map{
		"assessment": as,
		"forecast":   fc,
		"anomalies":  anomaly.ScanMunicipality(as.Municipality.ID),
		"funds":      funds.ForMunicipality(as.Municipality.ID),
		"signingKey": integrity.PublicKeyHex(as.Municipality.ID),
	})
}

func handleLeaderboard(c *fiber.Ctx) error {
	return c.JSON(scoring.Leaderboard(yearParam(c), c.Query("sector"), c.Query("popTier")))
}

func handleCompare(c *fiber.Ctx) error {
	var body struct {
		IDs  []string `json:"ids"`
		Year int      `json:"year"`
	}
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "expected {\"ids\":[...]}")
	}
	year := body.Year
	if year < data.FirstYear || year > data.LastYear {
		year = data.LastYear
	}
	if len(body.IDs) < 2 || len(body.IDs) > 10 {
		return fiber.NewError(fiber.StatusBadRequest, "compare 2 to 10 ULBs")
	}
	out := []scoring.Assessment{}
	for _, id := range body.IDs {
		if as, ok := scoring.Assess(id, year); ok {
			out = append(out, as)
		}
	}
	// Sector-level strengths and gaps across the comparison set.
	diff := []fiber.Map{}
	for _, sec := range data.Sectors {
		best, worst := "", ""
		bestV, worstV := -1.0, 101.0
		for _, as := range out {
			for _, s := range as.Sectors {
				if s.Code != sec.Code {
					continue
				}
				if s.Score > bestV {
					bestV, best = s.Score, as.Municipality.ShortName
				}
				if s.Score < worstV {
					worstV, worst = s.Score, as.Municipality.ShortName
				}
			}
		}
		if best == "" {
			continue
		}
		diff = append(diff, fiber.Map{
			"sector": sec.Code, "sectorName": sec.Name, "color": sec.Color,
			"leader": best, "leaderScore": bestV,
			"laggard": worst, "laggardScore": worstV,
			"spread": round1(bestV - worstV),
		})
	}
	return c.JSON(fiber.Map{"year": year, "assessments": out, "sectorSpread": diff})
}

func handleTrends(c *fiber.Ctx) error {
	m, ok := data.MunicipalityByID(c.Params("id"))
	if !ok {
		return fiber.NewError(fiber.StatusNotFound, "ULB not found")
	}
	st := data.Get()
	indCode := c.Query("indicator")

	if indCode != "" {
		ind, ok := data.IndicatorByCode(indCode)
		if !ok {
			return fiber.NewError(fiber.StatusNotFound, "indicator not found")
		}
		points := []fiber.Map{}
		for _, o := range st.Series(m.ID, ind.Code) {
			points = append(points, fiber.Map{
				"year": o.Year, "value": o.Value,
				"score": round1(data.Goalpost(ind, o.Value)), "provenance": o.Provenance,
			})
		}
		return c.JSON(fiber.Map{"municipality": m, "indicator": ind, "points": points})
	}

	series := []fiber.Map{}
	for y := data.FirstYear; y <= data.LastYear; y++ {
		row := fiber.Map{"year": y}
		comp, _ := scoring.CompositeAt(m, y)
		row["composite"] = comp
		row["stateMedian"] = scoring.StateMedianComposite(y)
		for _, sec := range data.Sectors {
			row[sec.Code] = round1(scoring.SectorScoreAt(m, sec.Code, y))
		}
		series = append(series, row)
	}
	return c.JSON(fiber.Map{"municipality": m, "series": series, "sectors": data.Sectors})
}

func handleForecast(c *fiber.Ctx) error {
	r, ok := forecast.Project(c.Params("id"), c.Query("sector"))
	if !ok {
		return fiber.NewError(fiber.StatusNotFound, "ULB not found or insufficient history")
	}
	return c.JSON(r)
}

func handleAnomalies(c *fiber.Ctx) error {
	flags := anomaly.Scan()
	if id := c.Query("municipality"); id != "" {
		flags = anomaly.ScanMunicipality(id)
	}
	if sev := c.Query("severity"); sev != "" {
		filtered := []anomaly.Flag{}
		for _, f := range flags {
			if f.Severity == sev {
				filtered = append(filtered, f)
			}
		}
		flags = filtered
	}
	return c.JSON(fiber.Map{"summary": anomaly.Summarise(flags), "flags": flags})
}

func handleGeoJSON(c *fiber.Ctx) error {
	year := yearParam(c)
	features := []fiber.Map{}
	for _, m := range data.Municipalities {
		as, _ := scoring.Assess(m.ID, year)
		props := fiber.Map{
			"id": m.ID, "name": m.ShortName, "fullName": m.Name,
			"district": m.District, "ulbType": m.ULBType,
			"population": m.Population, "popTier": m.PopTier, "terrain": m.Terrain,
			"composite": as.Composite, "uncertainty": as.Uncertainty,
			"cohortRank": as.CohortRank, "cohortSize": as.CohortSize,
			"stateRank": as.StateRank, "peerScore": as.PeerScore,
			"flags": len(anomaly.ScanMunicipality(m.ID)),
		}
		for _, s := range as.Sectors {
			props[s.Code] = s.Score
		}
		features = append(features, fiber.Map{
			"type":       "Feature",
			"properties": props,
			"geometry":   fiber.Map{"type": "Point", "coordinates": []float64{m.Lng, m.Lat}},
		})
	}
	return c.JSON(fiber.Map{
		"type": "FeatureCollection", "features": features,
		"note": "Prototype uses ULB centroids. Production swaps in ULB boundary polygons for true choropleth rendering.",
	})
}

func handleSubmissions(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{
		"stats":       integrity.Stats(),
		"submissions": integrity.List(c.Query("municipality")),
	})
}

func handleVerify(c *fiber.Ctx) error {
	var body struct {
		SubmissionID string `json:"submissionId"`
		Payload      string `json:"payload"`
	}
	if err := c.BodyParser(&body); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "expected {\"submissionId\":\"...\",\"payload\":\"optional tampered json\"}")
	}
	res, ok := integrity.Verify(body.SubmissionID, body.Payload)
	if !ok {
		return fiber.NewError(fiber.StatusNotFound, "submission not found")
	}
	return c.JSON(res)
}

func handleCopilot(c *fiber.Ctx) error {
	var body struct {
		Query string `json:"query"`
	}
	if err := c.BodyParser(&body); err != nil || body.Query == "" {
		return fiber.NewError(fiber.StatusBadRequest, "expected {\"query\":\"...\"}")
	}
	return c.JSON(copilot.Ask(body.Query))
}

func handleReportJSON(c *fiber.Ctx) error {
	b, ok := report.Build(c.Params("id"), yearParam(c))
	if !ok {
		return fiber.NewError(fiber.StatusNotFound, "ULB not found")
	}
	return c.JSON(b)
}

func handleReportHTML(c *fiber.Ctx) error {
	b, ok := report.Build(c.Params("id"), yearParam(c))
	if !ok {
		return fiber.NewError(fiber.StatusNotFound, "ULB not found")
	}
	html, err := report.RenderHTML(b)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, err.Error())
	}
	c.Set("Content-Type", "text/html; charset=utf-8")
	return c.SendString(html)
}

// ---------- helpers ----------

func round1(v float64) float64 {
	return float64(int(v*10+0.5)) / 10
}

func head[T any](xs []T, n int) []T {
	if len(xs) < n {
		return xs
	}
	return xs[:n]
}
