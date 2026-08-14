package copilot

import (
	"bytes"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"
)

// LLMEnabled reports whether an Anthropic key is configured. Without one the
// copilot still works — it just returns the engine-composed answer verbatim.
func LLMEnabled() bool { return os.Getenv("ANTHROPIC_API_KEY") != "" }

func llmModel() string {
	if m := os.Getenv("SETU_LLM_MODEL"); m != "" {
		return m
	}
	return "claude-sonnet-4-5"
}

const systemPrompt = `You are the policy copilot inside Setu360, a municipal performance benchmarking platform used by Indian ULB commissioners and state urban development officials.

You will be given FACTS retrieved from Setu360's scoring, anomaly-detection, forecasting and fund-correlation engines. Rewrite them as a briefing for a senior official who is not a data analyst.

Hard rules:
- Use only the numbers in the FACTS. Never invent, round differently, or extrapolate a figure.
- Return 3 to 5 lines, one insight per line, no bullet characters or numbering.
- Lead with what the official should do or watch, not with methodology.
- Plain professional English. No headings, no preamble, no sign-off.`

type anthropicRequest struct {
	Model     string    `json:"model"`
	MaxTokens int       `json:"max_tokens"`
	System    string    `json:"system"`
	Messages  []message `json:"messages"`
}

type message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type anthropicResponse struct {
	Content []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"content"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error"`
}

// narrate asks Claude to phrase the retrieved facts. Returns false on any
// failure so the caller keeps the deterministic answer.
func narrate(a Answer) ([]string, bool) {
	key := os.Getenv("ANTHROPIC_API_KEY")
	if key == "" || len(a.Body) == 0 {
		return nil, false
	}
	var sb strings.Builder
	sb.WriteString("QUESTION: " + a.Query + "\n\n")
	sb.WriteString("FACTS (from Setu360 engine: " + a.Engine + ")\n")
	sb.WriteString("- " + a.Headline + "\n")
	for _, b := range a.Body {
		sb.WriteString("- " + b + "\n")
	}

	payload, err := json.Marshal(anthropicRequest{
		Model:     llmModel(),
		MaxTokens: 700,
		System:    systemPrompt,
		Messages:  []message{{Role: "user", Content: sb.String()}},
	})
	if err != nil {
		return nil, false
	}

	req, err := http.NewRequest(http.MethodPost, "https://api.anthropic.com/v1/messages", bytes.NewReader(payload))
	if err != nil {
		return nil, false
	}
	req.Header.Set("content-type", "application/json")
	req.Header.Set("x-api-key", key)
	req.Header.Set("anthropic-version", "2023-06-01")

	client := &http.Client{Timeout: 25 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, false
	}

	var out anthropicResponse
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil || out.Error != nil {
		return nil, false
	}
	text := ""
	for _, c := range out.Content {
		if c.Type == "text" {
			text += c.Text
		}
	}
	lines := []string{}
	for _, l := range strings.Split(text, "\n") {
		l = strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(l), "-•*0123456789. "))
		if l != "" {
			lines = append(lines, l)
		}
	}
	if len(lines) == 0 {
		return nil, false
	}
	return lines, true
}
