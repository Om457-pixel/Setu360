/**
 * Scenario engine: reproduces Setu360's composite scoring in the browser so a
 * planner can move indicator values and see honest, recomputed results.
 *
 * The maths mirrors backend/internal/scoring:
 *   indicatorScore = clamp(100 * (value - worstRef) / (targetRef - worstRef))
 *   sectorScore    = Σ (indicatorWeight × indicatorScore)   [weights renormalised]
 *   composite      = Σ (sectorWeight × sectorScore)         [weights renormalised]
 */
import type { Assessment, IndicatorScore, LeaderboardRow } from "./api";

export type Overrides = Readonly<Record<string, number>>;

export function clamp(value: number, low = 0, high = 100): number {
  if (Number.isNaN(value)) return low;
  return Math.min(high, Math.max(low, value));
}

/** Goalpost normalisation. Works in both directions because targetRef < worstRef when lower is better. */
export function goalpost(value: number, worstRef: number, targetRef: number): number {
  const span = targetRef - worstRef;
  if (span === 0) return 0;
  return clamp((100 * (value - worstRef)) / span);
}

/** Inverse goalpost: the raw value that would produce a given 0-100 score. */
export function rawForScore(
  score: number,
  worstRef: number,
  targetRef: number,
): number {
  return worstRef + (clamp(score) / 100) * (targetRef - worstRef);
}

export function scoreOf(indicator: IndicatorScore, value: number): number {
  return goalpost(value, indicator.worstRef, indicator.targetRef);
}

export function valueOf(indicator: IndicatorScore, overrides: Overrides): number {
  const override = overrides[indicator.code];
  return typeof override === "number" && Number.isFinite(override)
    ? override
    : indicator.rawValue;
}

export interface SectorProjection {
  readonly code: string;
  readonly name: string;
  readonly color: string;
  readonly weight: number;
  readonly baseline: number;
  readonly projected: number;
}

export interface Projection {
  readonly composite: number;
  readonly baseline: number;
  readonly delta: number;
  readonly sectors: readonly SectorProjection[];
  /** True when any override sits outside the indicator's plausible annual movement. */
  readonly hasImplausibleMove: boolean;
}

function sectorScoreFrom(
  indicators: readonly IndicatorScore[],
  overrides: Overrides,
): number {
  let weighted = 0;
  let weight = 0;
  for (const indicator of indicators) {
    weighted += indicator.weight * scoreOf(indicator, valueOf(indicator, overrides));
    weight += indicator.weight;
  }
  // Guards against rounded weights that do not sum to exactly 1.
  return weight > 0 ? weighted / weight : 0;
}

/**
 * True when a move exceeds the plausible single-cycle band the anomaly screen
 * enforces. A move landing exactly on the band is allowed, so the comparison
 * carries a tolerance for floating-point drift.
 */
export function isImplausible(indicator: IndicatorScore, value: number): boolean {
  if (!Number.isFinite(indicator.volatility) || indicator.volatility <= 0) return false;
  const tolerance = 1e-9 * Math.max(1, Math.abs(indicator.volatility));
  return Math.abs(value - indicator.rawValue) > indicator.volatility + tolerance;
}

/** The raw-value window a single cycle can plausibly reach, bounded by the goalposts. */
export function plausibleRange(indicator: IndicatorScore): {
  readonly min: number;
  readonly max: number;
} {
  const bandLow = Math.min(indicator.worstRef, indicator.targetRef);
  const bandHigh = Math.max(indicator.worstRef, indicator.targetRef);
  const reach = indicator.volatility > 0 ? indicator.volatility : bandHigh - bandLow;
  return {
    min: Math.max(bandLow, indicator.rawValue - reach),
    max: Math.min(bandHigh, indicator.rawValue + reach),
  };
}

export function allIndicators(assessment: Assessment): readonly IndicatorScore[] {
  return assessment.sectors.flatMap((sector) => sector.indicators ?? []);
}

export function project(assessment: Assessment, overrides: Overrides): Projection {
  let projected = 0;
  let baseline = 0;
  let weight = 0;
  const sectors: SectorProjection[] = [];

  for (const sector of assessment.sectors) {
    const indicators = sector.indicators ?? [];
    if (indicators.length === 0) continue;
    const sectorBaseline = sectorScoreFrom(indicators, {});
    const sectorProjected = sectorScoreFrom(indicators, overrides);
    projected += sector.weight * sectorProjected;
    baseline += sector.weight * sectorBaseline;
    weight += sector.weight;
    sectors.push({
      code: sector.code,
      name: sector.name,
      color: sector.color,
      weight: sector.weight,
      baseline: sectorBaseline,
      projected: sectorProjected,
    });
  }

  const composite = weight > 0 ? projected / weight : 0;
  const baseComposite = weight > 0 ? baseline / weight : 0;
  const hasImplausibleMove = allIndicators(assessment).some((indicator) =>
    isImplausible(indicator, valueOf(indicator, overrides)),
  );

  return {
    composite: clamp(composite),
    baseline: clamp(baseComposite),
    delta: clamp(composite) - clamp(baseComposite),
    sectors,
    hasImplausibleMove,
  };
}

/** Recomputed state rank: the projected score inserted into the live leaderboard. */
export function rankWith(
  rows: readonly LeaderboardRow[],
  municipalityId: string,
  projectedScore: number,
): { readonly rank: number; readonly total: number } {
  const others = rows.filter((row) => row.municipality.id !== municipalityId);
  const ahead = others.filter((row) => row.score > projectedScore).length;
  return { rank: ahead + 1, total: others.length + 1 };
}

/** Recomputed rank inside the ULB's own population tier. */
export function cohortRankWith(
  rows: readonly LeaderboardRow[],
  municipality: { id: string; popTier: string },
  projectedScore: number,
): { readonly rank: number; readonly total: number } {
  const peers = rows.filter(
    (row) =>
      row.municipality.popTier === municipality.popTier &&
      row.municipality.id !== municipality.id,
  );
  const ahead = peers.filter((row) => row.score > projectedScore).length;
  return { rank: ahead + 1, total: peers.length + 1 };
}

/* ---------------- cheapest path to a target gain ---------------- */

export interface PlanStep {
  readonly code: string;
  readonly name: string;
  readonly sector: string;
  readonly unit: string;
  readonly fromValue: number;
  readonly toValue: number;
  readonly fromScore: number;
  readonly toScore: number;
  /** Composite points this single move adds. */
  readonly gain: number;
  /** Cumulative composite after this move. */
  readonly runningComposite: number;
  /** Composite points per unit of raw movement — the efficiency ranking. */
  readonly gainPerUnit: number;
}

export interface Plan {
  readonly steps: readonly PlanStep[];
  readonly targetGain: number;
  readonly achievedGain: number;
  /** True when plausible moves alone cannot reach the target this cycle. */
  readonly shortOfTarget: boolean;
  readonly overrides: Overrides;
}

/**
 * Greedy plan: move the indicator with the best composite gain per unit of raw
 * movement first, never exceeding one cycle's plausible band, and stop as soon
 * as the target is met. Greedy is optimal here because each indicator's
 * contribution is independent and linear in its own score.
 */
export function cheapestPath(
  assessment: Assessment,
  targetGain: number,
  weightOf: (indicator: IndicatorScore) => number = (indicator) =>
    indicator.globalWeight,
): Plan {
  const candidates = allIndicators(assessment)
    .map((indicator) => {
      const range = plausibleRange(indicator);
      // Direction is already encoded in the goalposts, so the better end of the
      // plausible window is whichever bound scores higher.
      const bestValue =
        scoreOf(indicator, range.max) >= scoreOf(indicator, range.min)
          ? range.max
          : range.min;
      const fromScore = scoreOf(indicator, indicator.rawValue);
      const toScore = scoreOf(indicator, bestValue);
      const gain = Math.max(0, (toScore - fromScore) * weightOf(indicator));
      const movement = Math.abs(bestValue - indicator.rawValue);
      return {
        indicator,
        bestValue,
        fromScore,
        toScore,
        gain,
        gainPerUnit: movement > 0 ? gain / movement : 0,
      };
    })
    .filter((candidate) => candidate.gain > 1e-9)
    .sort(
      (left, right) =>
        right.gainPerUnit - left.gainPerUnit || right.gain - left.gain,
    );

  const baseline = project(assessment, {}).composite;
  const steps: PlanStep[] = [];
  const overrides: Record<string, number> = {};
  let achieved = 0;

  for (const candidate of candidates) {
    if (achieved >= targetGain - 1e-9) break;
    overrides[candidate.indicator.code] = candidate.bestValue;
    const running = project(assessment, overrides).composite;
    achieved = running - baseline;
    steps.push({
      code: candidate.indicator.code,
      name: candidate.indicator.name,
      sector: candidate.indicator.sector,
      unit: candidate.indicator.unit,
      fromValue: candidate.indicator.rawValue,
      toValue: candidate.bestValue,
      fromScore: candidate.fromScore,
      toScore: candidate.toScore,
      gain: candidate.gain,
      runningComposite: running,
      gainPerUnit: candidate.gainPerUnit,
    });
  }

  return {
    steps,
    targetGain,
    achievedGain: achieved,
    shortOfTarget: achieved < targetGain - 1e-9,
    overrides,
  };
}

/* ---------------- peer twin ---------------- */

export interface TwinGap {
  readonly code: string;
  readonly name: string;
  readonly color: string;
  /** Composite points the twin gains over the subject in this sector. */
  readonly points: number;
  readonly sharePct: number;
  readonly subjectScore: number;
  readonly twinScore: number;
}

export interface PeerTwin {
  readonly row: LeaderboardRow;
  /** Euclidean distance across sector scores; smaller means more alike. */
  readonly distance: number;
  readonly scoreGap: number;
  readonly gaps: readonly TwinGap[];
}

/**
 * Finds the most similar ULB in the same population tier that scores higher,
 * then attributes the composite difference to sectors. "Closest" uses sector
 * profile distance, so the twin is structurally comparable rather than merely
 * adjacent in the ranking.
 */
export function findPeerTwin(
  assessment: Assessment,
  rows: readonly LeaderboardRow[],
): PeerTwin | null {
  const subject = assessment.municipality;
  const subjectSectors = new Map(
    assessment.sectors.map((sector) => [sector.code, sector.score]),
  );
  const weights = new Map(
    assessment.sectors.map((sector) => [sector.code, sector.weight]),
  );

  const better = rows.filter(
    (row) =>
      row.municipality.id !== subject.id &&
      row.municipality.popTier === subject.popTier &&
      row.score > assessment.composite,
  );
  if (better.length === 0) return null;

  let best: PeerTwin | null = null;
  for (const row of better) {
    let sumSquares = 0;
    let compared = 0;
    for (const [code, subjectScore] of subjectSectors) {
      const twinScore = row.sectors?.[code];
      if (typeof twinScore !== "number") continue;
      sumSquares += (twinScore - subjectScore) ** 2;
      compared += 1;
    }
    if (compared === 0) continue;
    const distance = Math.sqrt(sumSquares / compared);
    if (best === null || distance < best.distance) {
      const raw = [...subjectSectors.entries()].map(([code, subjectScore]) => {
        const twinScore = row.sectors?.[code] ?? subjectScore;
        const weight = weights.get(code) ?? 0;
        const sector = assessment.sectors.find((item) => item.code === code);
        return {
          code,
          name: sector?.name ?? code,
          color: sector?.color ?? "#1d6ff2",
          points: (twinScore - subjectScore) * weight,
          subjectScore,
          twinScore,
        };
      });
      const positive = raw.reduce(
        (total, item) => total + Math.max(0, item.points),
        0,
      );
      best = {
        row,
        distance,
        scoreGap: row.score - assessment.composite,
        gaps: raw
          .map((item) => ({
            ...item,
            sharePct: positive > 0 ? (100 * Math.max(0, item.points)) / positive : 0,
          }))
          .sort((left, right) => right.points - left.points),
      };
    }
  }
  return best;
}
