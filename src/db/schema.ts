import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  real,
  uniqueIndex,
  index,
  pgEnum,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["ADMIN"]);

export const matchStatusEnum = pgEnum("match_status", [
  "SCHEDULED",
  "LIVE",
  "FINISHED",
  "POSTPONED",
]);

export const gameweekTypeEnum = pgEnum("gameweek_type", [
  "REGULAR",
  "BLANK",
  "DOUBLE",
]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: varchar("display_name", { length: 80 }).notNull(),
  role: userRoleEnum("role").notNull().default("ADMIN"),
  preferredLocale: varchar("preferred_locale", { length: 5 }).notNull().default("es"),
  preferredTheme: varchar("preferred_theme", { length: 10 }).notNull().default("dark"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),
    index("sessions_expires_idx").on(table.expiresAt),
  ]
);

export const seasons = pgTable("seasons", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 40 }).notNull().unique(), // e.g. "2026-27"
  isActive: boolean("is_active").notNull().default(true),
  totalGameweeks: integer("total_gameweeks").notNull().default(38),
  lockMinutesBeforeKickoff: integer("lock_minutes_before_kickoff").notNull().default(5),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const clubs = pgTable("clubs", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  shortName: varchar("short_name", { length: 10 }).notNull(),
  stadium: varchar("stadium", { length: 100 }).notNull(),
  primaryColor: varchar("primary_color", { length: 16 }).notNull(),
  secondaryColor: varchar("secondary_color", { length: 16 }).notNull(),
  attackStrength: real("attack_strength").notNull().default(1.0),
  defenseStrength: real("defense_strength").notNull().default(1.0),
  formString: varchar("form_string", { length: 10 }).notNull().default("WDWDL"),
  externalId: integer("external_id"),
});

export const gameweeks = pgTable(
  "gameweeks",
  {
    id: serial("id").primaryKey(),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    name: varchar("name", { length: 40 }).notNull(),
    type: gameweekTypeEnum("type").notNull().default("REGULAR"),
    isCurrent: boolean("is_current").notNull().default(false),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("gameweeks_season_number_uidx").on(table.seasonId, table.number),
    index("gameweeks_current_idx").on(table.isCurrent),
  ]
);

export const scoringRules = pgTable("scoring_rules", {
  id: serial("id").primaryKey(),
  seasonId: integer("season_id")
    .notNull()
    .unique()
    .references(() => seasons.id, { onDelete: "cascade" }),
  exactScorePoints: integer("exact_score_points").notNull().default(5),
  goalDiffPoints: integer("goal_diff_points").notNull().default(3),
  outcomePoints: integer("outcome_points").notNull().default(2),
  derbyBonusPoints: integer("derby_bonus_points").notNull().default(2),
  bankerMultiplier: integer("banker_multiplier").notNull().default(2),
  maxBankersPerGameweek: integer("max_bankers_per_gameweek").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const matches = pgTable(
  "matches",
  {
    id: serial("id").primaryKey(),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    gameweekId: integer("gameweek_id")
      .notNull()
      .references(() => gameweeks.id, { onDelete: "cascade" }),
    homeClubId: integer("home_club_id")
      .notNull()
      .references(() => clubs.id),
    awayClubId: integer("away_club_id")
      .notNull()
      .references(() => clubs.id),
    kickoffAt: timestamp("kickoff_at", { withTimezone: true }).notNull(),
    status: matchStatusEnum("status").notNull().default("SCHEDULED"),
    homeScore: integer("home_score"),
    awayScore: integer("away_score"),
    isDerby: boolean("is_derby").notNull().default(false),
    derbyName: varchar("derby_name", { length: 80 }),
    postponedFromGw: integer("postponed_from_gw"),
    externalId: integer("external_id"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("matches_gameweek_idx").on(table.gameweekId),
    index("matches_kickoff_idx").on(table.kickoffAt),
    index("matches_status_idx").on(table.status),
    index("matches_season_idx").on(table.seasonId),
  ]
);

export const predictions = pgTable(
  "predictions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    predictedHome: integer("predicted_home").notNull(),
    predictedAway: integer("predicted_away").notNull(),
    isBanker: boolean("is_banker").notNull().default(false),
    usedAssistant: boolean("used_assistant").notNull().default(false),
    assistantSuggestedHome: integer("assistant_suggested_home"),
    assistantSuggestedAway: integer("assistant_suggested_away"),
    confidence: varchar("confidence", { length: 12 }).notNull().default("MEDIUM"),
    notes: text("notes"),
    pointsAwarded: integer("points_awarded").notNull().default(0),
    modelPointsAwarded: integer("model_points_awarded").notNull().default(0),
    outcomeType: varchar("outcome_type", { length: 20 }), // EXACT | GOAL_DIFF | OUTCOME | MISS
    isScored: boolean("is_scored").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("predictions_user_match_uidx").on(table.userId, table.matchId),
    index("predictions_match_idx").on(table.matchId),
    index("predictions_user_idx").on(table.userId),
  ]
);

export const seasonPredictions = pgTable(
  "season_predictions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    championClubId: integer("champion_club_id").references(() => clubs.id),
    top4ClubIds: text("top4_club_ids"), // JSON array of club IDs
    relegationClubIds: text("relegation_club_ids"), // JSON array of club IDs
    goldenBootPlayer: varchar("golden_boot_player", { length: 100 }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("season_predictions_user_season_uidx").on(table.userId, table.seasonId),
  ]
);

export const scoreAuditLogs = pgTable(
  "score_audit_logs",
  {
    id: serial("id").primaryKey(),
    matchId: integer("match_id").references(() => matches.id, { onDelete: "set null" }),
    actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 50 }).notNull(), // RESULT_SET | RESULT_CORRECTED | RECALCULATED | MATCH_UPDATED | RULES_UPDATED | IMPORT
    previousState: text("previous_state"),
    newState: text("new_state"),
    pointsDelta: integer("points_delta").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("score_audit_logs_match_idx").on(table.matchId),
    index("score_audit_logs_created_idx").on(table.createdAt),
  ]
);
