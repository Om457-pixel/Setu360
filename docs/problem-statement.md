# Setu360 — AI-Enabled Development Performance Benchmarking Platform
### Full Detailed Project Prompt for National-Level Hackathon Submission

> **Setu** (सेतु) = "bridge" in Hindi — the platform bridges fragmented municipal data into one standardized view. **360** = a full-circle view across sanitation, healthcare, education, infrastructure, and governance. (Rename freely — this is a working title.)

---

## 1. Problem Statement (Refined)

Municipalities in India are evaluated today through a patchwork of disconnected efforts — the Ministry of Housing and Urban Affairs' **Ease of Living Index (EoLI)** and **Municipal Performance Index (MPI)**, the annual **Swachh Survekshan** sanitation ranking, NITI Aayog's **SDG India Index**, and state-specific urban dashboards. Each uses different indicators, different survey cycles (often 1–2 years apart), different scoring methodologies, and mostly static PDF reports rather than live data. A district collector or ULB (Urban Local Body) commissioner has no single place to see, in real time, how their municipality stacks up against comparable peers across sanitation, healthcare, education, infrastructure, and governance — let alone *why* they're behind and *what to fix first*.

**Setu360** proposes a unified, AI-enabled benchmarking layer that sits on top of these fragmented sources (and adds new ones), standardizes them into comparable composite scores, and turns raw comparison into actionable, explainable insight for policymakers.

---

## 2. Why This Matters — Grounding in Real Indian Data Ecosystems

Cite these in your pitch deck — they prove the problem is real, not invented, and show judges you researched the domain instead of building a generic dashboard:

- **MoHUA's Ease of Living Index (2018/2019/2020)** assesses cities across Quality of Life, Economic Ability, and Sustainability — 14 categories, ~50 indicators — alongside a companion **Municipal Performance Index** covering 5 verticals (Services, Finance, Planning, Technology, Governance) across 20 sectors and ~100 indicators. These are the closest existing analogue to this problem statement — and they are periodic, manually compiled, and released as static reports, not a live platform.
- **Swachh Survekshan** (MoHUA) ranks cities annually on sanitation/cleanliness alone — a single-sector silo.
- **NITI Aayog's SDG India Index / SDG Urban Index & Dashboard** tracks Sustainable Development Goal progress at state and city level — another parallel, separately-run effort.
- Independent analyses of EoLI results have already flagged **regional disparities and gaps in WASH (Water, Sanitation & Hygiene)** performance, plus concerns like high crime-against-women incidence coexisting with high "quality of life" scores in some top-ranked cities — evidence that composite scores can mask serious sub-indicator problems unless the platform lets users drill down.
- Municipal performance research more broadly notes that **effective benchmarking requires normalizing for scope differences** — a city that runs water, sewer, and power services can't be compared raw against one that only runs water. Cross-jurisdiction, peer-normalized benchmarking is where real efficiency gaps get found — not raw leaderboard ranks.

**The core insight for your pitch:** India doesn't lack performance data — it lacks *standardization, real-time refresh, cross-sector integration, and explainability*. That's the gap Setu360 fills.

---

## 3. Solution Overview

Setu360 is a three-layer system:

1. **Data Layer** — ingests and harmonizes data from government sources (MoHUA indices, Swachh Survekshan, SDG dashboards, Census/data.gov.in, state ULB portals), IoT/sensor feeds where available, satellite/remote-sensing proxies, and manual municipal self-reporting.
2. **Intelligence Layer** — an AI scoring engine that normalizes indicators across sectors, computes explainable composite scores, detects anomalies/gaming in self-reported data, and forecasts trajectories.
3. **Experience Layer** — a KPI dashboard, geographic map, comparative analytics, and a natural-language copilot for officials, plus auto-generated policy-brief reports.

**Target users:** ULB commissioners and municipal officials, State Urban Development Departments, MoHUA/NITI Aayog-level policymakers, researchers and journalists, and — via a public-facing lite view — citizens.

---

## 4. Core Features (as specified, expanded)

| Feature | What it actually does |
|---|---|
| **KPI Dashboard** | Role-based dashboards (state official vs. ULB commissioner vs. citizen) showing live, weighted composite scores per sector, with drill-down from composite → sector → individual indicator. |
| **AI Benchmarking** | ML-driven composite scoring that goes beyond simple averaging — weighted, peer-cohort-normalized scores with confidence intervals. |
| **Comparative Analytics** | Side-by-side comparison of any 2–10 municipalities, filterable by state, population tier, or sector; auto-generated "strengths vs. gaps" summary. |
| **Trend Analysis** | Time-series view per indicator (year-over-year, and — where data permits — quarterly), with rate-of-change highlighted so improving-but-still-low performers are distinguished from stagnant ones. |
| **Geographic Visualization** | Interactive choropleth map (state → district → ULB) colored by composite or sector score, with heatmap overlays for specific indicators (e.g., open defecation rate, hospital-bed density). |
| **Report Generation** | One-click, auto-generated PDF/PPT policy briefs per municipality — score summary, peer comparison, top 3 gap areas, and suggested scheme linkages (e.g., "eligible for AMRUT 2.0 funding to close this water-supply gap"). |

---

## 5. Novelty — What Makes This Stand Out From "Just Another Dashboard"

Judges at national hackathons see dozens of KPI-dashboard submissions. These are the differentiators worth actually building (or at least prototyping + pitching as roadmap):

1. **Explainable composite scoring, not a black-box number.** Use an interpretable model (weighted multi-criteria scoring, or a simple ML model with SHAP/feature-attribution) so every score comes with "this municipality scored 62/100 in Sanitation — driven 40% by low waste-processing capacity, 35% by sewerage coverage, 25% by citizen complaint volume." Officials act on reasons, not ranks.

2. **Peer-cohort normalization.** Don't rank a 50,000-population hill town against Mumbai. Cluster municipalities by population tier, terrain/climate zone, and municipal budget before ranking — directly addresses the scope-normalization problem real municipal-benchmarking research flags as the #1 flaw in naive leaderboards.

3. **Data-integrity / anti-gaming layer.** Self-reported municipal data (like some Swachh Survekshan inputs) can be gamed. Add statistical anomaly detection (flag improbable jumps year-over-year) *and* cryptographic submission signing — each municipality signs its data upload (Ed25519, or frame it as PQC-ready using Dilithium given the post-quantum angle) so every score is traceable to a tamper-evident source. This is a genuinely strong differentiator for a cybersecurity-background team and something almost no competing team will build.

4. **Third-party objective proxy indicators.** Cross-check self-reported data against independent signals where feasible: night-time-lights satellite imagery as an economic-activity proxy, satellite-derived green-cover/air-quality data, and geotagged citizen photo reports for infrastructure claims — reducing total reliance on numbers municipalities report about themselves.

5. **Fund-to-outcome correlation engine.** Overlay scheme fund utilization (AMRUT, Smart Cities Mission, Swachh Bharat Mission, PM Awas Yojana) against actual indicator movement, surfacing questions like "which municipalities improved sanitation *without* proportional fund increase (best practice to replicate) vs. which spent heavily with flat outcomes."

6. **Citizen ground-truth layer.** A lightweight crowdsourced civic-issue reporting channel (mirrors real government interest — Jharkhand has run exactly this kind of program) feeding a "citizen perception score" that sits alongside official data as a sanity check, closing the loop between self-reported and lived experience.

7. **Natural-language policy copilot.** A chat interface over the data ("Which municipalities in Maharashtra fell behind peers in healthcare access this year, and why?") powered by an LLM with retrieval over the structured KPI database — turns a data analyst's multi-step query into one sentence for a non-technical official.

8. **Predictive trajectory forecasting.** Simple time-series forecasting (even a lightweight linear/Prophet model is fine for a hackathon) projecting "at current trend, District X will fall below the national sanitation median by 2028" — shifts the tool from *descriptive* to *early-warning*.

9. **Interoperability with India's real open-data rails.** Design ingestion connectors for **data.gov.in** (Open Government Data Platform) and the **India Urban Data Exchange (IUDX)** — a real MoHUA-backed Smart Cities data-sharing platform — instead of inventing a closed data model. Mentioning IUDX compatibility signals real domain research to judges.

10. **Federated, multi-tenant architecture.** Each state can run/own its instance and control what it publishes upward to a national aggregate view — addresses the real political sensitivity of state governments not wanting a purely centralized ranking imposed on them, while still producing national comparability.

---

## 6. Tech Stack

- **Frontend:** Next.js + Tailwind + shadcn/ui; **Recharts/D3** for trend charts, **Mapbox GL / Leaflet** with a GeoJSON layer of Indian state/district/ULB boundaries for the choropleth map.
- **Backend:** Go (Fiber) — reuse the same pattern as SanjivaniTalk/SpaceERP. All API routes, data ingestion/ETL jobs, scoring computation, and auth live here. Call the LLM API (Claude) directly from Go for the NL copilot and auto-generated report narratives — no separate Python service needed; Go's `net/http` client handles this fine, and it keeps the whole backend in one deployable binary.
- **Database:** PostgreSQL — with **PostGIS** enabled for geographic/district-boundary queries, and **pgvector** (as in SanjivaniTalk) for retrieval-augmented context behind the NL copilot. One database covers structured KPI data, geo data, and vector embeddings — no extra data store needed for a hackathon build.
- **Data integrity:** Ed25519 signing of municipal data submissions, implemented as a Go package — with a "PQC-ready (Dilithium/Kyber)" note in the pitch, a natural extension of your QRPAY work and a genuine differentiator to show live.
- **Mobile (optional stretch):** Flutter app for the citizen civic-reporting layer, reusing your Riverpod pattern from SpaceERP.

*(Redis caching and a dedicated ML microservice are worth adding post-hackathon if the platform goes further, but aren't needed to hit the MVP scope in Section 7 with this three-piece stack.)*
- **Deployment:** Docker Compose for the demo; a VPS is enough for judging.

---

## 7. MVP Scope for a 24–36 Hour Hackathon Build

Full national-scale data ingestion isn't buildable in a hackathon — scope the live demo tightly and pitch the rest as roadmap:

**Build for the demo:**
- 1 state, 8–12 municipalities, seeded with real published EoLI/MPI/Swachh Survekshan numbers (publicly available) plus a couple of synthetic "live update" data points to demo the trend/forecast features.
- Working KPI dashboard + geographic map + comparative analytics for those municipalities.
- The explainability layer (even a simple weighted-factor breakdown) running on real numbers — this is your strongest differentiator, don't skip it for polish elsewhere.
- The NL copilot answering 3–5 rehearsed but genuinely-functional queries against your seeded dataset.
- One auto-generated PDF policy brief, generated live during the demo.

**Pitch as roadmap (with architecture diagrams, not working code):**
- Full IUDX/data.gov.in integration, all-India scale, satellite proxy layer, citizen crowdsourcing app, multi-state federation.

---

## 8. Mapping to Expected Outcomes

| Expected Outcome (from problem statement) | How Setu360 delivers it |
|---|---|
| Standardized benchmarking | Peer-cohort-normalized composite scores across sectors |
| Improved governance | Anti-gaming data-integrity layer + transparent, auditable scoring |
| Better policy planning | Fund-to-outcome correlation + forecasting |
| Identification of development gaps | Explainable AI drill-down to indicator level |
| Data-driven decisions | NL copilot + auto-generated policy briefs |

---

## 9. Pitch Tips for Judges

- Open with the fragmentation problem (EoLI/MPI/Swachh Survekshan/SDG Index as separate, static, non-comparable efforts) — this shows domain research in the first 30 seconds.
- Lead your differentiators with **explainability** and **data integrity** — most competing teams will build a leaderboard; almost none will build tamper-evident, explainable scoring.
- Show, don't just claim: run the NL copilot live and generate a policy brief live.
- Close with the federation/roadmap slide so judges see you understand this can't be centrally imposed on states without their buy-in — a real, non-obvious insight.

---

*Researched against MoHUA's Ease of Living Index & Municipal Performance Index, Swachh Survekshan, NITI Aayog's SDG India Index/SDG Urban Dashboard, and India Urban Data Exchange (IUDX) as of August 2026. Verify the latest index cycle and IUDX API status closer to your build date, as government portals update periodically.*
