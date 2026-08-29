package main

import (
	"bufio"
	"log"
	"os"
	"strings"
)

// loadEnvFile reads simple KEY=VALUE lines from .env.local (and .env as a
// fallback) in the backend directory and puts them into the process
// environment.
//
// Why this exists: the connector reads secrets from the environment, and
// retyping a key in every new shell is how keys end up pasted into chat logs
// and committed files instead. Both filenames are covered by .gitignore.
//
// Deliberately minimal: no export keyword, no interpolation, no multiline
// values. Existing environment variables always win, so a value set in the
// shell or by the hosting platform is never overwritten by a stale file.
func loadEnvFile() {
	for _, name := range []string{".env.local", ".env"} {
		f, err := os.Open(name)
		if err != nil {
			continue // absent is the normal case, not an error
		}
		loaded := applyEnvLines(f, name)
		f.Close()
		if loaded > 0 {
			// Report count and names only. Never the values.
			log.Printf("Setu360 loaded %d variable(s) from %s", loaded, name)
		}
	}
}

func applyEnvLines(f *os.File, name string) int {
	loaded := 0
	sc := bufio.NewScanner(f)
	lineNo := 0
	for sc.Scan() {
		lineNo++
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, "export ")

		eq := strings.Index(line, "=")
		if eq <= 0 {
			log.Printf("Setu360 ignoring %s line %d: expected KEY=VALUE", name, lineNo)
			continue
		}
		key := strings.TrimSpace(line[:eq])
		val := strings.TrimSpace(line[eq+1:])

		// Strip one matching pair of surrounding quotes.
		if len(val) >= 2 {
			if (val[0] == '"' && val[len(val)-1] == '"') ||
				(val[0] == '\'' && val[len(val)-1] == '\'') {
				val = val[1 : len(val)-1]
			}
		}
		if key == "" || val == "" {
			continue
		}
		// Shell and platform values take precedence over the file.
		if _, exists := os.LookupEnv(key); exists {
			continue
		}
		if err := os.Setenv(key, val); err != nil {
			log.Printf("Setu360 could not set %s: %v", key, err)
			continue
		}
		loaded++
	}
	if err := sc.Err(); err != nil {
		log.Printf("Setu360 stopped reading %s: %v", name, err)
	}
	return loaded
}
