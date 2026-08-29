package report

import (
	"bytes"
	"fmt"
	"html/template"
)

// briefTemplate renders a print-ready A4 brief. Officials hit Ctrl+P (or the
// Download PDF button in the UI) and get a filed-ready document.
var briefTemplate = template.Must(template.New("brief").Funcs(template.FuncMap{
	"pct": func(f float64) string { return fmtF(f*100, 0) },
	"f1":  func(f float64) string { return fmtF(f, 1) },
	"f0":  func(f float64) string { return fmtF(f, 0) },
}).Parse(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{.Municipality}} — Setu360 Policy Brief {{.Year}}</title>
<style>
  @page { size: A4; margin: 14mm 14mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Inter, system-ui, sans-serif; color: #14181f; margin: 0; font-size: 10.5pt; line-height: 1.5; }
  .sheet { max-width: 210mm; margin: 0 auto; padding: 18px 26px 40px; }
  header { border-bottom: 3px solid #0f766e; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; }
  .brand { font-size: 20pt; font-weight: 700; letter-spacing: -0.4px; color: #0f766e; }
  .brand span { color: #14181f; }
  .tag { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 1.4px; color: #5b6472; margin-top: 2px; }
  .meta { text-align: right; font-size: 9pt; color: #5b6472; }
  h1 { font-size: 15pt; margin: 0 0 2px; }
  h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: 1px; color: #0f766e; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #d9e2e6; }
  .scorebar { display: flex; gap: 12px; margin: 16px 0 4px; }
  .card { flex: 1; border: 1px solid #d9e2e6; border-radius: 8px; padding: 10px 12px; background: #f8fafb; }
  .card .k { font-size: 8pt; text-transform: uppercase; letter-spacing: 1px; color: #5b6472; }
  .card .v { font-size: 17pt; font-weight: 700; color: #0f172a; line-height: 1.15; }
  .card .s { font-size: 8.5pt; color: #5b6472; }
  ul { margin: 6px 0 0; padding-left: 18px; }
  li { margin-bottom: 5px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 9.5pt; }
  th { text-align: left; background: #0f766e; color: #fff; padding: 6px 8px; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.6px; }
  td { padding: 6px 8px; border-bottom: 1px solid #e4eaee; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fafb; }
  .pill { display: inline-block; padding: 1px 7px; border-radius: 10px; font-size: 8pt; font-weight: 600; }
  .high { background: #fee2e2; color: #991b1b; }
  .medium { background: #fef3c7; color: #92400e; }
  .low { background: #e0f2fe; color: #075985; }
  .action td:first-child { font-weight: 700; color: #0f766e; }
  td .s, .s { font-size: 8.5pt; color: #5b6472; }
  footer { margin-top: 26px; border-top: 1px solid #d9e2e6; padding-top: 10px; font-size: 8pt; color: #5b6472; }
  .mono { font-family: "Cascadia Mono", Consolas, monospace; font-size: 8pt; word-break: break-all; }
  @media print { .noprint, .actionbar { display: none; } .sheet { padding: 0; } }
  .noprint { margin: 14px 0 0; }
  .noprint button, .actionbar button { background: #0f766e; color: #fff; border: 0; border-radius: 6px; padding: 9px 16px; font-size: 10pt; cursor: pointer; }
  /* Keep the export action in view; officials should not have to scroll for it. */
  .actionbar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; gap: 16px; background: #f6f8fc; border-bottom: 1px solid #d9e2e6; padding: 10px 26px; font-size: 9.5pt; color: #5b6472; }
  .actionbar strong { color: #14181f; }
</style>
</head>
<body>
<div class="actionbar">
  <span><strong>{{.Municipality}}</strong> · policy brief {{.Year}} · A4, ready to file</span>
  <button onclick="window.print()">Download as PDF</button>
</div>
<div class="sheet">
  <header>
    <div>
      <div class="brand">Setu<span>360</span></div>
      <div class="tag">Municipal Performance Brief · {{.Year}}</div>
    </div>
    <div class="meta">
      Generated {{.GeneratedAt}}<br>
      {{.State}} · {{.District}} district<br>
      Population {{.Population}} · {{.PopTier}} tier
    </div>
  </header>

  <h1>{{.Municipality}}</h1>
  <div class="tag">{{.ULBType}}</div>

  <div class="scorebar">
    <div class="card"><div class="k">Composite score</div><div class="v">{{f1 .Composite}}</div><div class="s">band {{f1 .CILow}}–{{f1 .CIHigh}} · confidence {{.Confidence}}</div></div>
    <div class="card"><div class="k">Peer cohort rank</div><div class="v">{{.CohortRank}}/{{.CohortSize}}</div><div class="s">{{.PopTier}} ULBs, {{.State}}</div></div>
    <div class="card"><div class="k">State rank</div><div class="v">{{.StateRank}}/{{.StateTotal}}</div><div class="s">all benchmarked ULBs</div></div>
    <div class="card"><div class="k">Integrity flags</div><div class="v">{{len .Integrity}}</div><div class="s">on this ULB's submissions</div></div>
  </div>

  <h2>Executive summary</h2>
  <ul>{{range .Executive}}<li>{{.}}</li>{{end}}</ul>

  <h2>Sector scorecard</h2>
  <table>
    <tr><th>Sector</th><th>Score</th><th>Weight</th><th>Cohort median</th><th>Cohort rank</th><th>YoY</th></tr>
    {{range .Sectors}}
    <tr><td>{{.Name}}</td><td>{{f1 .Score}}</td><td>{{pct .Weight}}%</td><td>{{f1 .CohortMedian}}</td><td>{{.CohortRank}}/{{.CohortSize}}</td><td>{{f1 .YoYDelta}}</td></tr>
    {{end}}
  </table>

  {{range .Sections}}
  <h2>{{.Title}}</h2>
  <ul>{{range .Lines}}<li>{{.}}</li>{{end}}</ul>
  {{end}}

  <h2>Priority actions and funding route</h2>
  <table>
    <tr><th>#</th><th>Gap</th><th>Current → target</th><th>Share of gap</th><th>Scheme window</th><th>Recommended action</th></tr>
    {{range .Actions}}
    <tr class="action"><td>{{.Priority}}</td><td>{{.Indicator}}<br><span class="s">{{.Sector}}</span></td><td>{{.Current}} → {{.Target}}</td><td>{{f0 .GapShare}}%</td><td>{{.Scheme}}<br><span class="s">{{.Window}}</span></td><td>{{.Action}}</td></tr>
    {{end}}
  </table>

  <footer>
    <strong>Traceability.</strong> <span class="mono">{{.Signature}}</span><br>
    <strong>Provenance.</strong> {{.Provenance}}
  </footer>

  <div class="noprint"><button onclick="window.print()">Download as PDF</button></div>
</div>
</body>
</html>`))

// RenderHTML produces the print-ready brief.
func RenderHTML(b Brief) (string, error) {
	var buf bytes.Buffer
	if err := briefTemplate.Execute(&buf, b); err != nil {
		return "", err
	}
	return buf.String(), nil
}

func fmtF(v float64, places int) string {
	return fmt.Sprintf("%.*f", places, v)
}
