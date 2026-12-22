import "dotenv/config";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb, closeDb, schema } from "./index";
import { generateMatchInsight } from "../lib/assistant";
import { calculatePredictionPoints, DEFAULT_SCORING_CONFIG } from "../lib/scoring";

const CLUBS_DATA = [
  { slug: "arsenal", name: "Arsenal", shortName: "ARS", stadium: "Emirates Stadium", primaryColor: "#EF0107", secondaryColor: "#FFFFFF", attackStrength: 1.42, defenseStrength: 0.72, formString: "WWWDW" },
  { slug: "aston-villa", name: "Aston Villa", shortName: "AVL", stadium: "Villa Park", primaryColor: "#670E36", secondaryColor: "#95BFE5", attackStrength: 1.18, defenseStrength: 0.96, formString: "WLDWW" },
  { slug: "bournemouth", name: "AFC Bournemouth", shortName: "BOU", stadium: "Vitality Stadium", primaryColor: "#DA291C", secondaryColor: "#000000", attackStrength: 1.02, defenseStrength: 1.05, formString: "DWLLW" },
  { slug: "brentford", name: "Brentford", shortName: "BRE", stadium: "Gtech Community Stadium", primaryColor: "#E30613", secondaryColor: "#FFFFFF", attackStrength: 1.08, defenseStrength: 1.08, formString: "LWDWL" },
  { slug: "brighton", name: "Brighton & Hove Albion", shortName: "BHA", stadium: "Amex Stadium", primaryColor: "#0057B8", secondaryColor: "#FFFFFF", attackStrength: 1.16, defenseStrength: 0.98, formString: "WDWWL" },
  { slug: "chelsea", name: "Chelsea", shortName: "CHE", stadium: "Stamford Bridge", primaryColor: "#034694", secondaryColor: "#FFFFFF", attackStrength: 1.28, defenseStrength: 0.9, formString: "WWDWD" },
  { slug: "crystal-palace", name: "Crystal Palace", shortName: "CRY", stadium: "Selhurst Park", primaryColor: "#1B458F", secondaryColor: "#C4122E", attackStrength: 0.92, defenseStrength: 1.06, formString: "LDWDL" },
  { slug: "everton", name: "Everton", shortName: "EVE", stadium: "Hill Dickinson Stadium", primaryColor: "#003399", secondaryColor: "#FFFFFF", attackStrength: 0.85, defenseStrength: 1.02, formString: "DDLWL" },
  { slug: "fulham", name: "Fulham", shortName: "FUL", stadium: "Craven Cottage", primaryColor: "#111111", secondaryColor: "#FFFFFF", attackStrength: 1.05, defenseStrength: 0.97, formString: "WDLWD" },
  { slug: "ipswich-town", name: "Ipswich Town", shortName: "IPS", stadium: "Portman Road", primaryColor: "#0044A9", secondaryColor: "#FFFFFF", attackStrength: 0.78, defenseStrength: 1.26, formString: "LLDLW" },
  { slug: "leicester-city", name: "Leicester City", shortName: "LEI", stadium: "King Power Stadium", primaryColor: "#003090", secondaryColor: "#FDBE11", attackStrength: 0.86, defenseStrength: 1.22, formString: "LLWLD" },
  { slug: "liverpool", name: "Liverpool", shortName: "LIV", stadium: "Anfield", primaryColor: "#C8102E", secondaryColor: "#00B2A9", attackStrength: 1.5, defenseStrength: 0.75, formString: "WWWWW" },
  { slug: "manchester-city", name: "Manchester City", shortName: "MCI", stadium: "Etihad Stadium", primaryColor: "#6CABDD", secondaryColor: "#1C2C5B", attackStrength: 1.46, defenseStrength: 0.82, formString: "WLWDW" },
  { slug: "manchester-united", name: "Manchester United", shortName: "MUN", stadium: "Old Trafford", primaryColor: "#DA291C", secondaryColor: "#FBE122", attackStrength: 1.06, defenseStrength: 1.04, formString: "LWDLW" },
  { slug: "newcastle-united", name: "Newcastle United", shortName: "NEW", stadium: "St James' Park", primaryColor: "#241F20", secondaryColor: "#FFFFFF", attackStrength: 1.2, defenseStrength: 0.92, formString: "WWLDW" },
  { slug: "nottingham-forest", name: "Nottingham Forest", shortName: "NFO", stadium: "City Ground", primaryColor: "#DD0000", secondaryColor: "#FFFFFF", attackStrength: 1.04, defenseStrength: 0.86, formString: "WWWDL" },
  { slug: "southampton", name: "Southampton", shortName: "SOU", stadium: "St Mary's Stadium", primaryColor: "#D71920", secondaryColor: "#FFFFFF", attackStrength: 0.74, defenseStrength: 1.32, formString: "LLLLD" },
  { slug: "tottenham", name: "Tottenham Hotspur", shortName: "TOT", stadium: "Tottenham Hotspur Stadium", primaryColor: "#132257", secondaryColor: "#FFFFFF", attackStrength: 1.24, defenseStrength: 1.0, formString: "WLLWW" },
  { slug: "west-ham", name: "West Ham United", shortName: "WHU", stadium: "London Stadium", primaryColor: "#7A263A", secondaryColor: "#1BB1E7", attackStrength: 0.94, defenseStrength: 1.14, formString: "LDLLW" },
  { slug: "wolves", name: "Wolverhampton Wanderers", shortName: "WOL", stadium: "Molineux Stadium", primaryColor: "#FDB913", secondaryColor: "#231F20", attackStrength: 0.88, defenseStrength: 1.2, formString: "LWLLL" },
];

async function seed() {
  const db = getDb();

  console.log("Seeding PremCast PL database...");

  // 1. Single Admin user
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@premcast.local").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "PremCast2026!";
  const adminDisplayName = process.env.ADMIN_DISPLAY_NAME || "Admin Manager";

  let [admin] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, adminEmail))
    .limit(1);

  if (!admin) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    [admin] = await db
      .insert(schema.users)
      .values({
        email: adminEmail,
        passwordHash,
        displayName: adminDisplayName,
        role: "ADMIN",
        preferredLocale: "es",
        preferredTheme: "dark",
      })
      .returning();
    console.log(`Created single ADMIN user: ${adminEmail}`);
  } else {
    console.log(`ADMIN user already exists: ${adminEmail}`);
  }

  if (!admin) throw new Error("Failed to ensure admin user");

  // 2. Season
  let [season] = await db
    .select()
    .from(schema.seasons)
    .where(eq(schema.seasons.name, "2026-27"))
    .limit(1);

  if (!season) {
    [season] = await db
      .insert(schema.seasons)
      .values({
        name: "2026-27",
        isActive: true,
        totalGameweeks: 38,
        lockMinutesBeforeKickoff: 5,
      })
      .returning();
  }
  if (!season) throw new Error("Failed to ensure season");

  // 3. Scoring Rules
  const [existingRules] = await db
    .select()
    .from(schema.scoringRules)
    .where(eq(schema.scoringRules.seasonId, season.id))
    .limit(1);

  if (!existingRules) {
    await db.insert(schema.scoringRules).values({
      seasonId: season.id,
      exactScorePoints: DEFAULT_SCORING_CONFIG.exactScorePoints,
      goalDiffPoints: DEFAULT_SCORING_CONFIG.goalDiffPoints,
      outcomePoints: DEFAULT_SCORING_CONFIG.outcomePoints,
      derbyBonusPoints: DEFAULT_SCORING_CONFIG.derbyBonusPoints,
      bankerMultiplier: DEFAULT_SCORING_CONFIG.bankerMultiplier,
      maxBankersPerGameweek: 1,
    });
  }

  // 4. 20 Premier League Clubs
  const clubMap = new Map<string, typeof schema.clubs.$inferSelect>();
  for (const clubData of CLUBS_DATA) {
    const [existing] = await db
      .select()
      .from(schema.clubs)
      .where(eq(schema.clubs.slug, clubData.slug))
      .limit(1);

    if (existing) {
      clubMap.set(clubData.slug, existing);
    } else {
      const [inserted] = await db.insert(schema.clubs).values(clubData).returning();
      if (inserted) clubMap.set(clubData.slug, inserted);
    }
  }
  console.log(`Ensured ${clubMap.size} Premier League clubs.`);

  // 5. Gameweeks (GW15 Finished, GW16 Finished, GW17 Current Open, GW18 Upcoming DGW)
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const hourMs = 60 * 60 * 1000;

  const gwDefs = [
    { number: 15, name: "Gameweek 15", type: "REGULAR" as const, isCurrent: false, deadlineAt: new Date(now - 14 * dayMs) },
    { number: 16, name: "Gameweek 16", type: "REGULAR" as const, isCurrent: false, deadlineAt: new Date(now - 7 * dayMs) },
    { number: 17, name: "Gameweek 17", type: "REGULAR" as const, isCurrent: true, deadlineAt: new Date(now + 2 * dayMs) },
    { number: 18, name: "Gameweek 18", type: "DOUBLE" as const, isCurrent: false, deadlineAt: new Date(now + 9 * dayMs) },
  ];

  const gwMap = new Map<number, typeof schema.gameweeks.$inferSelect>();
  for (const gwDef of gwDefs) {
    const [existing] = await db
      .select()
      .from(schema.gameweeks)
      .where(eq(schema.gameweeks.name, gwDef.name))
      .limit(1);

    if (existing) {
      gwMap.set(gwDef.number, existing);
    } else {
      const [inserted] = await db
        .insert(schema.gameweeks)
        .values({
          seasonId: season.id,
          ...gwDef,
        })
        .returning();
      if (inserted) gwMap.set(gwDef.number, inserted);
    }
  }

  // Only seed matches if none exist yet for this season
  const existingMatches = await db
    .select({ id: schema.matches.id })
    .from(schema.matches)
    .where(eq(schema.matches.seasonId, season.id))
    .limit(1);

  if (existingMatches.length === 0) {
    type SeedMatch = {
      gw: number;
      home: string;
      away: string;
      offsetMs: number;
      status: "SCHEDULED" | "FINISHED" | "POSTPONED";
      homeScore: number | null;
      awayScore: number | null;
      isDerby?: boolean;
      derbyName?: string;
      pred?: { home: number; away: number; isBanker?: boolean; usedAssistant?: boolean };
      postponedFromGw?: number;
    };

    const fixtures: SeedMatch[] = [
      // GW15 (Finished)
      { gw: 15, home: "arsenal", away: "tottenham", offsetMs: -14 * dayMs, status: "FINISHED", homeScore: 2, awayScore: 1, isDerby: true, derbyName: "North London Derby", pred: { home: 2, away: 1 } },
      { gw: 15, home: "liverpool", away: "everton", offsetMs: -14 * dayMs + 3 * hourMs, status: "FINISHED", homeScore: 3, awayScore: 0, isDerby: true, derbyName: "Merseyside Derby", pred: { home: 2, away: 0, isBanker: true } },
      { gw: 15, home: "manchester-city", away: "aston-villa", offsetMs: -13 * dayMs, status: "FINISHED", homeScore: 2, awayScore: 2, pred: { home: 3, away: 1 } },
      { gw: 15, home: "chelsea", away: "brentford", offsetMs: -13 * dayMs + 2 * hourMs, status: "FINISHED", homeScore: 2, awayScore: 1, pred: { home: 2, away: 1, usedAssistant: true } },
      { gw: 15, home: "newcastle-united", away: "west-ham", offsetMs: -13 * dayMs + 4 * hourMs, status: "FINISHED", homeScore: 3, awayScore: 1, pred: { home: 2, away: 0 } },
      { gw: 15, home: "brighton", away: "fulham", offsetMs: -12 * dayMs, status: "FINISHED", homeScore: 1, awayScore: 1, pred: { home: 2, away: 1 } },
      { gw: 15, home: "nottingham-forest", away: "manchester-united", offsetMs: -12 * dayMs + 3 * hourMs, status: "FINISHED", homeScore: 1, awayScore: 0, pred: { home: 1, away: 1 } },
      { gw: 15, home: "bournemouth", away: "crystal-palace", offsetMs: -12 * dayMs + 5 * hourMs, status: "FINISHED", homeScore: 2, awayScore: 0, pred: { home: 2, away: 1 } },
      { gw: 15, home: "leicester-city", away: "wolves", offsetMs: -12 * dayMs + 6 * hourMs, status: "FINISHED", homeScore: 1, awayScore: 2, pred: { home: 1, away: 1 } },
      { gw: 15, home: "ipswich-town", away: "southampton", offsetMs: -12 * dayMs + 7 * hourMs, status: "FINISHED", homeScore: 2, awayScore: 1, pred: { home: 1, away: 0 } },

      // GW16 (Finished)
      { gw: 16, home: "manchester-city", away: "manchester-united", offsetMs: -7 * dayMs, status: "FINISHED", homeScore: 3, awayScore: 1, isDerby: true, derbyName: "Manchester Derby", pred: { home: 3, away: 1, isBanker: true } },
      { gw: 16, home: "tottenham", away: "chelsea", offsetMs: -7 * dayMs + 3 * hourMs, status: "FINISHED", homeScore: 2, awayScore: 3, isDerby: true, derbyName: "London Derby", pred: { home: 1, away: 2 } },
      { gw: 16, home: "liverpool", away: "fulham", offsetMs: -6 * dayMs, status: "FINISHED", homeScore: 2, awayScore: 0, pred: { home: 3, away: 0 } },
      { gw: 16, home: "arsenal", away: "everton", offsetMs: -6 * dayMs + 2 * hourMs, status: "FINISHED", homeScore: 2, awayScore: 0, pred: { home: 2, away: 0, usedAssistant: true } },
      { gw: 16, home: "aston-villa", away: "nottingham-forest", offsetMs: -6 * dayMs + 4 * hourMs, status: "FINISHED", homeScore: 1, awayScore: 1, pred: { home: 2, away: 1 } },
      { gw: 16, home: "brentford", away: "newcastle-united", offsetMs: -5 * dayMs, status: "FINISHED", homeScore: 2, awayScore: 2, pred: { home: 1, away: 2 } },
      { gw: 16, home: "crystal-palace", away: "brighton", offsetMs: -5 * dayMs + 2 * hourMs, status: "FINISHED", homeScore: 1, awayScore: 2, isDerby: true, derbyName: "M23 Derby", pred: { home: 0, away: 2 } },
      { gw: 16, home: "west-ham", away: "wolves", offsetMs: -5 * dayMs + 4 * hourMs, status: "FINISHED", homeScore: 2, awayScore: 1, pred: { home: 1, away: 0 } },
      { gw: 16, home: "southampton", away: "leicester-city", offsetMs: -5 * dayMs + 6 * hourMs, status: "FINISHED", homeScore: 0, awayScore: 2, pred: { home: 1, away: 1 } },
      { gw: 16, home: "bournemouth", away: "ipswich-town", offsetMs: -5 * dayMs + 8 * hourMs, status: "FINISHED", homeScore: 3, awayScore: 0, pred: { home: 2, away: 0 } },

      // GW17 (Current Open - Ready for predictions with Assistant!)
      { gw: 17, home: "arsenal", away: "liverpool", offsetMs: 2 * dayMs, status: "SCHEDULED", homeScore: null, awayScore: null, isDerby: true, derbyName: "Title Clash Derby" },
      { gw: 17, home: "manchester-united", away: "bournemouth", offsetMs: 2 * dayMs + 2 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "chelsea", away: "everton", offsetMs: 2 * dayMs + 4 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "aston-villa", away: "manchester-city", offsetMs: 3 * dayMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "tottenham", away: "nottingham-forest", offsetMs: 3 * dayMs + 2 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "newcastle-united", away: "ipswich-town", offsetMs: 3 * dayMs + 4 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "brighton", away: "west-ham", offsetMs: 3 * dayMs + 6 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "fulham", away: "southampton", offsetMs: 4 * dayMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "brentford", away: "leicester-city", offsetMs: 4 * dayMs + 2 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 17, home: "wolves", away: "crystal-palace", offsetMs: 4 * dayMs + 4 * hourMs, status: "POSTPONED", homeScore: null, awayScore: null },

      // GW18 (Upcoming Double Gameweek with rescheduled fixture)
      { gw: 18, home: "liverpool", away: "leicester-city", offsetMs: 9 * dayMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 18, home: "manchester-city", away: "everton", offsetMs: 9 * dayMs + 2 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 18, home: "chelsea", away: "fulham", offsetMs: 9 * dayMs + 4 * hourMs, status: "SCHEDULED", homeScore: null, awayScore: null, isDerby: true, derbyName: "West London Derby" },
      { gw: 18, home: "arsenal", away: "ipswich-town", offsetMs: 10 * dayMs, status: "SCHEDULED", homeScore: null, awayScore: null },
      { gw: 18, home: "wolves", away: "crystal-palace", offsetMs: 11 * dayMs, status: "SCHEDULED", homeScore: null, awayScore: null, postponedFromGw: 17 },
    ];

    for (const f of fixtures) {
      const gw = gwMap.get(f.gw);
      const home = clubMap.get(f.home);
      const away = clubMap.get(f.away);
      if (!gw || !home || !away) continue;

      const insight = generateMatchInsight(home, away, { isDerby: f.isDerby });

      const [match] = await db
        .insert(schema.matches)
        .values({
          seasonId: season.id,
          gameweekId: gw.id,
          homeClubId: home.id,
          awayClubId: away.id,
          kickoffAt: new Date(now + f.offsetMs),
          status: f.status,
          homeScore: f.homeScore,
          awayScore: f.awayScore,
          isDerby: Boolean(f.isDerby),
          derbyName: f.derbyName ?? null,
          postponedFromGw: f.postponedFromGw ?? null,
        })
        .returning();

      if (match && f.pred) {
        const isFinished = f.status === "FINISHED" && f.homeScore !== null && f.awayScore !== null;
        const userCalc = isFinished
          ? calculatePredictionPoints(f.pred.home, f.pred.away, f.homeScore!, f.awayScore!, {
              isDerby: f.isDerby,
              isBanker: f.pred.isBanker,
            })
          : null;
        const modelCalc = isFinished
          ? calculatePredictionPoints(
              insight.recommendedHome,
              insight.recommendedAway,
              f.homeScore!,
              f.awayScore!,
              { isDerby: f.isDerby, isBanker: false }
            )
          : null;

        await db.insert(schema.predictions).values({
          userId: admin.id,
          matchId: match.id,
          predictedHome: f.pred.home,
          predictedAway: f.pred.away,
          isBanker: Boolean(f.pred.isBanker),
          usedAssistant: Boolean(f.pred.usedAssistant),
          assistantSuggestedHome: insight.recommendedHome,
          assistantSuggestedAway: insight.recommendedAway,
          confidence: insight.confidence,
          pointsAwarded: userCalc?.points ?? 0,
          modelPointsAwarded: modelCalc?.points ?? 0,
          outcomeType: userCalc?.outcomeType ?? null,
          isScored: isFinished,
        });
      }
    }
    console.log(`Seeded ${fixtures.length} fixtures across 4 gameweeks.`);
  }

  // 6. Initial Season Prediction for admin
  const [existingSeasonPred] = await db
    .select()
    .from(schema.seasonPredictions)
    .where(eq(schema.seasonPredictions.seasonId, season.id))
    .limit(1);

  if (!existingSeasonPred) {
    const liv = clubMap.get("liverpool");
    const ars = clubMap.get("arsenal");
    const mci = clubMap.get("manchester-city");
    const che = clubMap.get("chelsea");
    const sou = clubMap.get("southampton");
    const ips = clubMap.get("ipswich-town");
    const lei = clubMap.get("leicester-city");

    await db.insert(schema.seasonPredictions).values({
      userId: admin.id,
      seasonId: season.id,
      championClubId: liv?.id ?? null,
      top4ClubIds: JSON.stringify([liv?.id, ars?.id, mci?.id, che?.id].filter(Boolean)),
      relegationClubIds: JSON.stringify([sou?.id, ips?.id, lei?.id].filter(Boolean)),
      goldenBootPlayer: "Erling Haaland",
    });
  }

  console.log("Seed completed successfully.");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
