export interface ClubStrengthInput {
  attackStrength: number; // ~0.7 to 1.6 (1.0 = league average)
  defenseStrength: number; // ~0.7 to 1.4 (lower is better defense)
  formString: string; // e.g. "WWDLW"
}

export interface ScoreProbability {
  home: number;
  away: number;
  probability: number; // 0..100
}

export interface MatchPredictionInsight {
  expectedHomeGoals: number;
  expectedAwayGoals: number;
  homeWinProb: number; // 0..100
  drawProb: number; // 0..100
  awayWinProb: number; // 0..100
  bttsProb: number; // 0..100
  over25Prob: number; // 0..100
  recommendedHome: number;
  recommendedAway: number;
  topScores: ScoreProbability[];
  confidence: "HIGH" | "MEDIUM" | "LOW";
  confidenceScore: number; // 0..100
  bankerRecommended: boolean;
  edgeSummaryEs: string;
  edgeSummaryEn: string;
}

const LEAGUE_AVG_GOALS_PER_TEAM = 1.48;
const HOME_ADVANTAGE_FACTOR = 1.14;
const MAX_GOALS = 6;

function factorial(n: number): number {
  if (n <= 1) return 1;
  let result = 1;
  for (let i = 2; i <= n; i += 1) {
    result *= i;
  }
  return result;
}

export function poissonPmf(lambda: number, k: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
}

/**
 * Converts last-5 form string ("WWLDW") into a gentle multiplier around 1.0 (0.88 .. 1.12).
 */
export function formFactor(formString: string): number {
  const clean = formString.toUpperCase().replace(/[^WDL]/g, "").slice(-5);
  if (clean.length === 0) return 1.0;

  let points = 0;
  for (const ch of clean) {
    if (ch === "W") points += 3;
    else if (ch === "D") points += 1;
  }
  const maxPoints = clean.length * 3;
  const ratio = points / maxPoints; // 0..1
  return 0.88 + ratio * 0.24;
}

/**
 * Computes statistical prediction insights using an independent Poisson goal model
 * enriched with Premier League home advantage, attack/defense ratings and recent form.
 */
export function generateMatchInsight(
  home: ClubStrengthInput,
  away: ClubStrengthInput,
  options: { isDerby?: boolean } = {}
): MatchPredictionInsight {
  const homeForm = formFactor(home.formString);
  const awayForm = formFactor(away.formString);

  // Derbies tend to be slightly tighter tactically
  const derbyTension = options.isDerby ? 0.94 : 1.0;

  const rawHomeLambda =
    LEAGUE_AVG_GOALS_PER_TEAM *
    home.attackStrength *
    away.defenseStrength *
    HOME_ADVANTAGE_FACTOR *
    homeForm *
    derbyTension;

  const rawAwayLambda =
    LEAGUE_AVG_GOALS_PER_TEAM *
    away.attackStrength *
    home.defenseStrength *
    awayForm *
    derbyTension;

  const lambdaHome = Math.min(3.6, Math.max(0.35, rawHomeLambda));
  const lambdaAway = Math.min(3.2, Math.max(0.3, rawAwayLambda));

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let btts = 0;
  let over25 = 0;
  const matrix: { home: number; away: number; p: number }[] = [];

  for (let h = 0; h <= MAX_GOALS; h += 1) {
    const pHome = poissonPmf(lambdaHome, h);
    for (let a = 0; a <= MAX_GOALS; a += 1) {
      const pAway = poissonPmf(lambdaAway, a);
      const p = pHome * pAway;
      matrix.push({ home: h, away: a, p });

      if (h > a) homeWin += p;
      else if (h === a) draw += p;
      else awayWin += p;

      if (h >= 1 && a >= 1) btts += p;
      if (h + a >= 3) over25 += p;
    }
  }

  // Normalize percentages to account for tail > MAX_GOALS
  const totalProb = homeWin + draw + awayWin || 1;
  const homeWinProb = Math.round((homeWin / totalProb) * 100);
  const drawProb = Math.round((draw / totalProb) * 100);
  const awayWinProb = Math.max(0, 100 - homeWinProb - drawProb);

  matrix.sort((a, b) => b.p - a.p);

  const topScores: ScoreProbability[] = matrix.slice(0, 3).map((entry) => ({
    home: entry.home,
    away: entry.away,
    probability: Number(((entry.p / totalProb) * 100).toFixed(1)),
  }));

  const best = topScores[0] ?? { home: 1, away: 1, probability: 10 };

  const maxOutcomeProb = Math.max(homeWinProb, drawProb, awayWinProb);
  const confidenceScore = Math.min(95, Math.max(35, Math.round(maxOutcomeProb * 1.15)));

  let confidence: "HIGH" | "MEDIUM" | "LOW" = "LOW";
  if (maxOutcomeProb >= 58 && !options.isDerby) confidence = "HIGH";
  else if (maxOutcomeProb >= 45) confidence = "MEDIUM";

  const bankerRecommended = maxOutcomeProb >= 62 && !options.isDerby;

  let edgeSummaryEs = "Partido muy parejo; el empate tiene alto valor.";
  let edgeSummaryEn = "Very balanced matchup; the draw holds strong value.";

  if (homeWinProb >= 60) {
    edgeSummaryEs = "Fuerte favoritismo local por potencia ofensiva y ventaja de estadio.";
    edgeSummaryEn = "Strong home edge backed by attacking output and venue advantage.";
  } else if (homeWinProb >= 47) {
    edgeSummaryEs = "Ligera ventaja para el local; se espera un duelo controlado.";
    edgeSummaryEn = "Slight home advantage; expect a controlled contest.";
  } else if (awayWinProb >= 55) {
    edgeSummaryEs = "El visitante parte como favorito claro pese a jugar fuera de casa.";
    edgeSummaryEn = "Clear away favorite despite playing on the road.";
  } else if (awayWinProb >= 44) {
    edgeSummaryEs = "Visitante con mejor momento reciente; opción sólida a domicilio.";
    edgeSummaryEn = "Away side carries stronger recent form; solid road pick.";
  }

  if (options.isDerby) {
    edgeSummaryEs += " Al ser un derbi, se aplicó ajuste por tensión táctica (+bono).";
    edgeSummaryEn += " Derby tactical tension adjustment applied (+bonus eligible).";
  }

  return {
    expectedHomeGoals: Number(lambdaHome.toFixed(2)),
    expectedAwayGoals: Number(lambdaAway.toFixed(2)),
    homeWinProb,
    drawProb,
    awayWinProb,
    bttsProb: Math.round((btts / totalProb) * 100),
    over25Prob: Math.round((over25 / totalProb) * 100),
    recommendedHome: best.home,
    recommendedAway: best.away,
    topScores,
    confidence,
    confidenceScore,
    bankerRecommended,
    edgeSummaryEs,
    edgeSummaryEn,
  };
}
