// Setu360 API — AI-enabled municipal development benchmarking.
package main

import (
	"log"
	"net"
	"os"
	"time"

	"setu360/internal/anomaly"
	"setu360/internal/copilot"
	"setu360/internal/data"
	"setu360/internal/forecast"
	"setu360/internal/funds"
	"setu360/internal/httpapi"
	"setu360/internal/scoring"
)

func main() {
	// Must run before anything reads configuration.
	loadEnvFile()

	app := httpapi.New()
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	st := data.Get()
	warmStart := time.Now()
	scoring.Leaderboard(data.LastYear, "", "")
	anomaly.Scan()
	funds.Analyse()
	forecast.EarlyWarnings()
	log.Printf("Setu360 engines warmed in %s", time.Since(warmStart).Round(time.Millisecond))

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
