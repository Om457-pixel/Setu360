import fc from "fast-check";
import type { Assessment, IndicatorScore, LeaderboardRow, Municipality } from "./api";
import {
  allIndicators,
  cheapestPath,
  cohortRankWith,
  findPeerTwin,
  goalpost,
  isImplausible,
  plausibleRange,
  project,
  rankWith,
  rawForScore,
  scoreOf,
  type Overrides,
} from "./scenario";

/* ---------------- generators ---------------- */

const municipality = (id: string, popTier = "Million+"): Municipality => ({
  id,
  name: `${id} Municipal Corporation`,
  shortName: id.toUpperCase(),
  district: "Test",
  state: "Maharashtra",
  ulbType: "Municipal Corporation",
  population: 1_200_000,
  popTier,
  terrain: "plain",
  budgetCrore: 900,
  lat: 19,
  lng: 73,
  serviceScope: [],
});

const indicatorArb = (sector: string, index: number) =>
  fc
    .record({
      worstRef: fc.integer({ min: 0, max: 40 }),
      span: fc.integer({ min: 10, max: 100 }),
      lowerBetter: fc.boolean(),
      offset: fc.integer({ min: 0, max: 100 }),
      weight: fc.integer({ min: 1, max: 10 }),
      volatility: fc.integer({ min: 1, max: 20 }),
    })
    .map(({ worstRef, span, lowerBetter, offset, weight, volatility }) => {
      const targetRef = lowerBetter ? worstRef - span : worstRef + span;
      const low = Math.min(worstRef, targetRef);
      const rawValue = low + (offset / 100) * span;
      const indicator: IndicatorScore = {
        code: `${sector}_ind_${index}`,
        name: `Indicator ${index}`,
        sector,
        unit: "%",
        direction: lowerBetter ? "lower_better" : "higher_better",
        source: "test",
        rawValue,
        score: goalpost(rawValue, worstRef, targetRef),
        weight: weight / 10,
        globalWeight: weight / 100,
        pointsLost: 0,
        gapSharePct: 0,
        provenance: "published",
        cohortMedianRaw: rawValue,
        cohortPercentile: 50,
        yoyDelta: 0,
        worstRef,
        targetRef,
        volatility,
      };
      return indicator;
    });

const assessmentArb = fc
  .array(
    fc.record({
      code: fc.constantFrom("sanitation", "healthcare", "education", "infrastructure"),
      weight: fc.integer({ min: 1, max: 5 }),
      indicators: fc.array(indicatorArb("s", 0), { minLength: 1, maxLength: 4 }),
    }),
    { minLength: 1, maxLength: 4 },
  )
  .map((sectors) => {
    const unique = sectors.filter(
      (sector, index) => sectors.findIndex((s) => s.code === sector.code) === index,
    );
    const assessment = {
      municipality: municipality("mh-test"),
      year: 2025,
      composite: 0,
      uncertainty: 3,
      ciLow: 0,
      ciHigh: 0,
      confidence: "Medium",
      peerScore: 50,
      stateRank: 5,
      stateTotal: 19,
      cohortRank: 2,
      cohortSize: 8,
      cohort: {
        key: "Maharashtra / Million+",
        popTier: "Million+",
        size: 8,
        members: [],
        medianPopulation: 1_000_000,
        medianPerCapitaBudget: 7000,
        rationale: "",
      },
      sectors: unique.map((sector, sectorIndex) => ({
        code: sector.code,
        name: sector.code,
        color: "#1d6ff2",
        score: 0,
        peerScore: 50,
        weight: sector.weight / 10,
        cohortRank: 1,
        cohortSize: 8,
        stateRank: 1,
        stateTotal: 19,
        cohortMedian: 50,
        stateMedian: 50,
        yoyDelta: 0,
        pointsLost: 0,
        gapSharePct: 0,
        indicators: sector.indicators.map((indicator, index) => ({
          ...indicator,
          code: `${sector.code}_${sectorIndex}_${index}`,
        })),
        excludedCount: 0,
        excludedReason: null,
      })),
      topGaps: [],
      topStrengths: [],
      maskedProblems: null,
      dataQuality: {
        total: 1,
        published: 1,
        selfReported: 0,
        modelled: 0,
        proxy: 0,
        corroborated: 1,
        publishedShare: 100,
        corroboratedShare: 100,
      },
      trajectory: [],
      scopeExclusions: null,
    } satisfies Assessment;
    return assessment;
  });

const overridesArb = (assessment: Assessment) =>
  fc
    .array(
      fc.tuple(
        fc.constantFrom(...allIndicators(assessment).map((indicator) => indicator.code)),
        fc.double({ min: -500, max: 500, noNaN: true }),
      ),
      { maxLength: 8 },
    )
    .map((pairs) => Object.fromEntries(pairs) as Overrides);

/* ---------------- properties ---------------- */

describe("scenario engine", () => {
  // Feature: scenario-planner, Property 1: Empty overrides reproduce the baseline
  it("returns the baseline composite when nothing is changed", () => {
    fc.assert(
      fc.property(assessmentArb, (assessment) => {
        const result = project(assessment, {});
        expect(result.composite).toBeCloseTo(result.baseline, 10);
        expect(result.delta).toBeCloseTo(0, 10);
        expect(result.hasImplausibleMove).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: scenario-planner, Property 2: Composite stays inside 0-100
  it("keeps every projected score bounded", () => {
    fc.assert(
      fc.property(
        assessmentArb.chain((assessment) =>
          fc.tuple(fc.constant(assessment), overridesArb(assessment)),
        ),
        ([assessment, overrides]) => {
          const result = project(assessment, overrides);
          expect(result.composite).toBeGreaterThanOrEqual(0);
          expect(result.composite).toBeLessThanOrEqual(100);
          for (const sector of result.sectors) {
            expect(sector.projected).toBeGreaterThanOrEqual(0);
            expect(sector.projected).toBeLessThanOrEqual(100);
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: scenario-planner, Property 3: Improving an indicator never lowers the composite
  it("is monotonic in each indicator's own score", () => {
    fc.assert(
      fc.property(
        assessmentArb.chain((assessment) =>
          fc.tuple(
            fc.constant(assessment),
            fc.constantFrom(...allIndicators(assessment)),
            fc.double({ min: 0, max: 100, noNaN: true }),
          ),
        ),
        ([assessment, indicator, targetScore]) => {
          const current = scoreOf(indicator, indicator.rawValue);
          const better = Math.max(current, targetScore);
          const improved = project(assessment, {
            [indicator.code]: rawForScore(better, indicator.worstRef, indicator.targetRef),
          });
          expect(improved.composite).toBeGreaterThanOrEqual(improved.baseline - 1e-9);
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: scenario-planner, Property 4: Goalpost normalisation clamps and inverts
  it("clamps beyond the goalposts and round trips through the inverse", () => {
    fc.assert(
      fc.property(
        indicatorArb("s", 1),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (indicator, score) => {
          const beyondTarget = indicator.targetRef + (indicator.targetRef - indicator.worstRef);
          const beyondWorst = indicator.worstRef - (indicator.targetRef - indicator.worstRef);
          expect(scoreOf(indicator, beyondTarget)).toBe(100);
          expect(scoreOf(indicator, beyondWorst)).toBe(0);

          const raw = rawForScore(score, indicator.worstRef, indicator.targetRef);
          expect(scoreOf(indicator, raw)).toBeCloseTo(score, 6);
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: scenario-planner, Property 5: Plans only propose plausible single-cycle moves
  it("never proposes a move the anomaly screen would flag", () => {
    fc.assert(
      fc.property(
        assessmentArb,
        fc.double({ min: 0.5, max: 25, noNaN: true }),
        (assessment, target) => {
          const plan = cheapestPath(assessment, target);
          const byCode = new Map(
            allIndicators(assessment).map((indicator) => [indicator.code, indicator]),
          );

          for (const step of plan.steps) {
            const indicator = byCode.get(step.code)!;
            const range = plausibleRange(indicator);
            expect(step.toValue).toBeGreaterThanOrEqual(range.min - 1e-9);
            expect(step.toValue).toBeLessThanOrEqual(range.max + 1e-9);
            expect(isImplausible(indicator, step.toValue)).toBe(false);
            expect(step.gain).toBeGreaterThan(0);
          }

          const applied = project(assessment, plan.overrides);
          expect(applied.hasImplausibleMove).toBe(false);
          expect(applied.composite).toBeGreaterThanOrEqual(applied.baseline - 1e-9);
        },
      ),
      { numRuns: 150 },
    );
  });

  // Feature: scenario-planner, Property 6: Plans are ordered by efficiency and stop at the target
  it("orders steps by gain per unit and stops once the target is met", () => {
    fc.assert(
      fc.property(
        assessmentArb,
        fc.double({ min: 0.5, max: 25, noNaN: true }),
        (assessment, target) => {
          const plan = cheapestPath(assessment, target);
          for (let index = 1; index < plan.steps.length; index += 1) {
            expect(plan.steps[index - 1].gainPerUnit).toBeGreaterThanOrEqual(
              plan.steps[index].gainPerUnit - 1e-9,
            );
          }
          // Every step except the last is needed to reach the target.
          if (plan.steps.length > 1 && !plan.shortOfTarget) {
            const baseline = project(assessment, {}).composite;
            const withoutLast = plan.steps
              .slice(0, -1)
              .reduce<Record<string, number>>((acc, step) => {
                acc[step.code] = step.toValue;
                return acc;
              }, {});
            expect(project(assessment, withoutLast).composite - baseline).toBeLessThan(
              target,
            );
          }
          expect(plan.achievedGain).toBeGreaterThanOrEqual(-1e-9);
        },
      ),
      { numRuns: 150 },
    );
  });
});

/* ---------------- ranking and twin ---------------- */

const row = (id: string, score: number, popTier = "Million+"): LeaderboardRow => ({
  rank: 0,
  cohortRank: 0,
  municipality: municipality(id, popTier),
  score,
  peerScore: 50,
  uncertainty: 3,
  yoyDelta: 0,
  sectors: { sanitation: score, healthcare: score - 5 },
  flags: 0,
});

describe("rank recomputation", () => {
  // Feature: scenario-planner, Property 7: Rank improves monotonically with score
  it("never worsens the rank when the projected score rises", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 100, noNaN: true }), {
          minLength: 1,
          maxLength: 20,
        }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (scores, first, second) => {
          const rows = scores.map((score, index) => row(`peer-${index}`, score));
          const low = Math.min(first, second);
          const high = Math.max(first, second);
          const lowRank = rankWith(rows, "mh-test", low).rank;
          const highRank = rankWith(rows, "mh-test", high).rank;
          expect(highRank).toBeLessThanOrEqual(lowRank);
          expect(rankWith(rows, "mh-test", high).total).toBe(rows.length + 1);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("counts only same-tier peers for the cohort rank", () => {
    const rows = [
      row("a", 90, "Million+"),
      row("b", 80, "Million+"),
      row("c", 95, "1-5 Lakh"),
    ];
    const result = cohortRankWith(rows, { id: "mh-test", popTier: "Million+" }, 85);
    expect(result).toEqual({ rank: 2, total: 3 });
  });
});

describe("peer twin", () => {
  it("picks the closest better performer in the same tier and attributes the gap", () => {
    fc.assert(
      fc.property(assessmentArb, (assessment) => {
        const rows = [
          row("mh-test", assessment.composite),
          row("far", Math.min(100, assessment.composite + 30)),
          row("near", Math.min(100, assessment.composite + 2)),
          row("other-tier", 100, "Below 1 Lakh"),
        ];
        const twin = findPeerTwin(assessment, rows);
        if (twin === null) return;

        expect(twin.row.municipality.popTier).toBe(assessment.municipality.popTier);
        expect(twin.row.score).toBeGreaterThan(assessment.composite);
        const shares = twin.gaps.reduce((total, gap) => total + gap.sharePct, 0);
        expect(shares === 0 || Math.abs(shares - 100) < 1e-6).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it("returns null when no same-tier peer performs better", () => {
    const assessment = {
      ...({} as Assessment),
      municipality: municipality("mh-test"),
      composite: 99,
      sectors: [],
    } as Assessment;
    expect(findPeerTwin(assessment, [row("weak", 40)])).toBeNull();
  });
});
