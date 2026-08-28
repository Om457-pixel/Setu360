<p align="center">
  <img src="frontend/public/logo.png" alt="Setu360" height="64">
</p>

<h1 align="center">Setu360 — AI-Enabled Municipal Development Benchmarking</h1>

<p align="center">
  <b>Team VisionX</b> &nbsp;·&nbsp; National Hackathon, Round 2 &nbsp;·&nbsp;
  Go 1.26 + Fiber &nbsp;·&nbsp; Next.js 16 + TypeScript
</p>

---

One composite, explainable view of urban local body (ULB) performance across
sanitation, healthcare, education, infrastructure and governance, built on a
Maharashtra pilot dataset of 19 ULBs and 25 indicators over 2019–2025.

**Quick start** — two processes, no database, no container runtime:

```bash
# terminal 1 — Go API on :8787
cd backend && go run .          # PowerShell: $env:PORT=8787; go run .

# terminal 2 — Next.js UI on :3000
cd frontend && npm install && npm run dev
```

**Live application:** <https://frontend-ashen-two-29.vercel.app>

The Round 2 submission document is
[`docs/Setu360-Prototype-Documentation.pdf`](docs/Setu360-Prototype-Documentation.pdf).

**🚀 Production deployment** — The public Next.js site and proxied Go API run on Vercel under one user-facing URL.

India does not lack municipal performance data. EoLI, MPI, Swachh Survekshan and
the SDG Urban Index all exist — as separate, periodic, static reports that cannot
be compared with one another. Setu360 is the layer that standardises them, ranks
inside fair peer groups, explains every score, and refuses to trust a number just
because a ULB filed it.

## What actually runs in this prototype

Everything below is live code operating on the seeded dataset, not a mockup.

| Capability | Where it lives | What makes it more than a dashboard |
|---|---|---|
| Explainable composite scoring | `backend/internal/scoring` | Goalpost normalisation (0–100 against a published worst case and a policy target) so any score is reproducible by hand. The composite gap is attributed to individual indicators by points forgone. |
| Service-scope normalisation | `backend/internal/scoring` | A ULB is never scored on a utility it does not operate. Latur has no sewerage network, so those indicators are dropped and the remaining weights renormalised. This is the flaw most leaderboards have. |
| Peer-cohort ranking | `backend/internal/scoring` | Ranks are computed inside a state + population-tier cohort, with a standardised peer index (cohort mean 50, SD 15) reported next to the absolute score. Ratnagiri sits mid-table on raw score and first in its own cohort. |
| Uncertainty and provenance | `backend/internal/model`, `scoring` | Every observation carries provenance (published / proxy-verified / self-reported / modelled). The score ships with a provenance-weighted uncertainty band and a confidence label. |
| Anti-gaming screen | `backend/internal/anomaly` | Flags movement beyond an indicator's plausible band, capital-intensive gains with no matching capital spend, jumps that coincide with a switch to self-reporting, and zero-variance filings. |
| Tamper-evident submissions | `backend/internal/integrity` | Each ULB holds an Ed25519 keypair and signs the SHA-256 digest of its filing. The UI lets you edit a signed payload and watch verification fail. Signing sits behind an interface for the ML-DSA (Dilithium) migration. |
| Trajectory forecasting | `backend/internal/forecast` | OLS trend per ULB and sector, projected three years out with a prediction band, compared against the *peer median's own trend* — so "falling behind" means falling behind a moving bar. |
| Fund-to-outcome correlation | `backend/internal/funds` | Scheme money against measured indicator movement. Produces the two lists a state secretary needs: replicate this delivery model, and audit this spend. |
| Natural-language copilot | `backend/internal/copilot` | Routes a question to the engine that owns the answer and composes a grounded reply with citations. Optionally uses Claude to phrase the retrieved facts; the numbers never come from the model. |
| One-click policy brief | `backend/internal/report` | Print-ready A4 brief: score composition, gap attribution, masked problems, integrity flags, and priority actions mapped to the specific scheme window that funds them. |

## Running it

Two processes. No database, no Docker, nothing to provision — the dataset is
embedded so the demo cannot fail on a dependency.

```powershell
# terminal 1 — Go API on :8787
cd setu360/backend
$env:PORT=8787
go run .

# terminal 2 — Next.js UI on :3000
cd setu360/frontend
npm install
npm run dev
```

Open the deployed application at <https://frontend-ashen-two-29.vercel.app>.

Optional: set `ANTHROPIC_API_KEY` before starting the backend and the copilot
will phrase engine output through Claude. Without it the copilot still answers
fully from the deterministic engines.

## Submission documentation

`docs/Setu360-Prototype-Documentation.pdf` is the Round 2 submission document
(15 pages): problem framing, full scoring mathematics, integrity heuristics,
forecasting and correlation methods, API reference, measured performance,
findings from the pilot data, stated limitations and roadmap.

Rebuild it with `powershell -ExecutionPolicy Bypass -File .\docs\build.ps1`
(requires a LaTeX distribution; MiKTeX or TeX Live both work).

## Routes

| Route | What it is |
|---|---|
| `/` | Landing page. Hero, live product preview wired to the real API, and the case for why this is not a leaderboard. |
| `/dashboard` | State overview: KPI band, sector medians, filterable leaderboard, cohort table, early warnings. |
| `/ulb/[id]` | ULB scorecard: composite dial with uncertainty band, gap attribution, masked problems, trajectory, forecast, full indicator detail, integrity flags, fund conversion. |
| `/map` | Geographic bubble map, colourable by composite or any sector. |
| `/compare` | 2–8 ULBs side by side with radar, peer-index correction and spread analysis. |
| `/funds` | Spend-to-outcome scatter, per-sector correlation, replicate/audit lists. |
| `/integrity` | Signature workbench (edit a signed payload and watch it fail) plus the anomaly table. |
| `/copilot` | Natural-language chat over the engines. |

## Interface

A light technical drawing rather than a dashboard skin: paper background,
visible blueprint rules dividing every section, orange registration squares at
panel corners, draftsman's brackets around key panels, square corners
throughout, and no shadows except a single hard offset on floating elements.

- **Type** — Chakra Petch (squared techno) for headlines, JetBrains Mono for
  everything else. Both self-hosted via `next/font`, no runtime font requests.
- **Colour** — one orange (`#f2761b`) carries every action: buttons, markers,
  active nav, alerts. Performance uses a separate teal → olive → gold → burnt →
  red ramp. Keeping them apart matters: if orange meant both, a mid-table score
  would read as a call to action.
- **Controls** — `.btn` (accent / ink / line), `.field`, `.tick` micro-labels,
  `.mk` corner markers and `.brk` brackets are defined once in
  `frontend/app/globals.css`.

Design tokens live in `frontend/app/globals.css` (`--color-void`, `--color-panel`,
`--color-line`, `--color-brand`, …) and the shared chart chrome in
`frontend/lib/format.ts`, so the whole surface can be recoloured from two files.

### Copilot

The copilot is a two-column console. The left column is the conversation; the
right rail is persistent context — which of the four engines answered, the
sources cited by the latest answer, and the dataset scope the copilot is allowed
to speak about. Answers are rendered in a fixed grounded format: an engine strip
naming the intent and the engine, a headline, then numbered insight rows, then
follow-up prompts. Empty state is a prompt library grouped by the engine each
question routes to, so the routing is legible before anything is asked.

## Demo path (about four minutes)

1. **Landing** (`/`) — one line on the problem, then scroll to the preview: it
   is not a screenshot, it is the live scorecard for Sambhajinagar rendered from
   the API. Then hit **Open the dashboard**.
2. **Dashboard** — state median, sector medians, leaderboard. Point out
   Ratnagiri: rank 10 overall, rank 1 in its cohort. That gap is the argument
   for peer normalisation.
3. **Chhatrapati Sambhajinagar scorecard** (`/ulb/mh-csmc`) — the score
   decomposes into "Urban Infrastructure 30% of the gap, water supply duration
   9% on its own, 6.2 hours a day against a 24-hour target". Officials act on
   reasons, not ranks.
4. **Pune scorecard** — above the state median overall, yet non-revenue water
   sits in the bottom quartile of its cohort. Flagged as a masked problem, which
   a headline rank would hide.
5. **Data integrity** (`/integrity`) — Sambhajinagar reported waste processing
   up 40.7 points in one cycle with a 5.3% change in sanitation spending. The
   screen flags it high severity. Then edit a signed payload in the browser and
   hit verify: TAMPER DETECTED.
6. **Fund to outcome** (`/funds`) — Kolhapur converts modest money into large
   gains, Latur spends heavily with flat outcomes. Infrastructure correlation is
   negative across the state: the biggest spenders are moving least.
7. **Copilot** (`/copilot`) — ask "Which ULBs are set to fall below their peer
   median by 2028?" and "Where has scheme money been spent without outcomes?"
8. **Policy brief** — generate it live from any scorecard and print to PDF.

## Architecture

```
Next.js 16 + Tailwind 4 + Recharts + Leaflet        (frontend/)
        │  REST over JSON
Go 1.26 + Fiber — one static binary                  (backend/)
        ├── data        embedded seed store, goalpost definitions
        ├── scoring     normalisation, cohorts, gap attribution
        ├── anomaly     anti-gaming screen
        ├── forecast    OLS projection vs peer-median trend
        ├── funds       spend-to-outcome correlation
        ├── integrity   Ed25519 signing and verification
        ├── copilot     NL routing + optional Claude narration
        └── report      policy brief (JSON + print-ready HTML)
```

Production swaps the embedded store for PostgreSQL with PostGIS (ULB boundary
polygons for a true choropleth) and pgvector (retrieval for the copilot). The
store is already behind a narrow interface, so that is a driver change rather
than a rewrite.

## Roadmap (pitched, not built)

- Ingestion connectors for data.gov.in and the India Urban Data Exchange (IUDX)
  instead of a closed data model.
- Satellite proxy layer: night-time lights as an economic-activity proxy,
  green-cover and air-quality derivation.
- Flutter citizen app feeding geotagged ground-truth into a citizen perception
  score that sits beside official data.
- Federated multi-tenancy so each state owns its instance and controls what it
  publishes upward — a national ranking cannot be imposed on states without it.
- ML-DSA (Dilithium) signing rotation for post-quantum readiness.

## Data provenance and honesty

The seeded dataset covers 19 real Maharashtra ULBs with real names, Census 2011
populations, real coordinates and indicative budgets. Indicator definitions,
goalposts, units and source attributions follow MoHUA EoLI/MPI, Swachh
Survekshan, AMRUT SLB, UDISE+ and NHM HMIS conventions.

**The indicator values themselves are calibrated to published national ranges for
demonstration, not transcribed from the official indices.** Three anomalies are
deliberately injected so the anti-gaming engine has something real to catch. This
is stated in the UI, in the API `/meta` response, and in the footer of every
generated policy brief. Swapping in official published figures is a seed-data
change, not an engine change.
#
