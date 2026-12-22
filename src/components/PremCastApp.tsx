"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Trophy,
  BarChart3,
  Calendar,
  Settings,
  LogOut,
  Moon,
  Sun,
  Globe,
  Sparkles,
  Flame,
  Target,
  Zap,
  Crown,
  Shield,
  RefreshCw,
  Download,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import type { WorkspacePayload, MatchDTO } from "@/lib/workspace-data";
import { getDictionary, type Locale } from "@/lib/i18n";
import { ClubBadge } from "./ClubBadge";
import { MatchCard } from "./MatchCard";

type TabKey = "dashboard" | "standings" | "analytics" | "season" | "admin";

export function PremCastApp({ initialData }: { initialData: WorkspacePayload }) {
  const router = useRouter();
  const [data, setData] = useState<WorkspacePayload>(initialData);
  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");
  const [locale, setLocale] = useState<Locale>(initialData.user.preferredLocale);
  const [theme, setTheme] = useState<"dark" | "light">(initialData.user.preferredTheme);
  const [selectedGw, setSelectedGw] = useState<number>(() => {
    const cur = initialData.gameweeks.find((g) => g.isCurrent);
    return cur?.number ?? initialData.gameweeks[0]?.number ?? 17;
  });
  const [filter, setFilter] = useState<"all" | "pending" | "derby">("all");

  // Season predictions form
  const [championId, setChampionId] = useState<number | "">(
    initialData.seasonPrediction.championClubId ?? ""
  );
  const [top4Ids, setTop4Ids] = useState<number[]>(initialData.seasonPrediction.top4ClubIds);
  const [relegationIds, setRelegationIds] = useState<number[]>(
    initialData.seasonPrediction.relegationClubIds
  );
  const [goldenBoot, setGoldenBoot] = useState<string>(
    initialData.seasonPrediction.goldenBootPlayer
  );
  const [seasonMsg, setSeasonMsg] = useState<string | null>(null);

  // Admin state
  const [adminSubTab, setAdminSubTab] = useState<"results" | "rules" | "audit">("results");
  const [rulesForm, setRulesForm] = useState(initialData.scoringRules);
  const [adminMsg, setAdminMsg] = useState<string | null>(null);
  const [importJson, setImportJson] = useState<string>("");
  const [recalculating, setRecalculating] = useState(false);

  const t = getDictionary(locale);

  useEffect(() => {
    setData(initialData);
    setRulesForm(initialData.scoringRules);
  }, [initialData]);

  useEffect(() => {
    const savedTheme = localStorage.getItem("premcast_theme");
    const nextTheme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : theme;
    setTheme(nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");

    const savedLocale = localStorage.getItem("premcast_locale");
    if (savedLocale === "es" || savedLocale === "en") setLocale(savedLocale);
  }, []);

  const refreshData = () => {
    router.refresh();
  };

  const toggleTheme = async () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("premcast_theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
    await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredTheme: next }),
    }).catch(() => {});
  };

  const toggleLocale = async () => {
    const next: Locale = locale === "es" ? "en" : "es";
    setLocale(next);
    localStorage.setItem("premcast_locale", next);
    await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLocale: next }),
    }).catch(() => {});
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  };

  const gwMatches = data.matches.filter((m) => m.gameweekNumber === selectedGw);
  const currentGwObj = data.gameweeks.find((g) => g.number === selectedGw);
  const pendingInGw = gwMatches.filter(
    (m) => m.status === "SCHEDULED" && !m.isLocked && !m.prediction
  ).length;

  const filteredMatches = gwMatches.filter((m) => {
    if (filter === "pending") return !m.prediction && !m.isLocked;
    if (filter === "derby") return m.isDerby;
    return true;
  });

  const accuracyPct =
    data.analytics.scoredCount > 0
      ? Math.round((data.analytics.correctCount / data.analytics.scoredCount) * 100)
      : 0;

  const toggleMultiClub = (
    clubId: number,
    list: number[],
    setList: (v: number[]) => void,
    max: number
  ) => {
    if (list.includes(clubId)) {
      setList(list.filter((id) => id !== clubId));
    } else if (list.length < max) {
      setList([...list, clubId]);
    }
  };

  const handleSaveSeason = async () => {
    setSeasonMsg(null);
    const res = await fetch("/api/season-predictions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seasonId: data.season.id,
        championClubId: championId === "" ? null : Number(championId),
        top4ClubIds: top4Ids,
        relegationClubIds: relegationIds,
        goldenBootPlayer: goldenBoot || null,
      }),
    });
    if (res.ok) {
      setSeasonMsg(t.season.savedSeason);
      refreshData();
    }
  };

  const handleRecalculateAll = async () => {
    setRecalculating(true);
    setAdminMsg(null);
    const res = await fetch("/api/admin/recalculate", { method: "POST" });
    setRecalculating(false);
    if (res.ok) {
      setAdminMsg(t.admin.recalculated);
      refreshData();
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMsg(null);
    const res = await fetch("/api/admin/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rulesForm),
    });
    if (res.ok) {
      setAdminMsg(t.admin.rulesSaved);
      refreshData();
    }
  };

  const handleImportResults = async () => {
    setAdminMsg(null);
    try {
      const parsed = JSON.parse(importJson);
      const results = Array.isArray(parsed) ? parsed : parsed.results;
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results }),
      });
      const json = await res.json();
      if (res.ok) {
        setAdminMsg(`Imported ${json.updated} match(es).`);
        setImportJson("");
        refreshData();
      } else {
        setAdminMsg(json.error || t.common.error);
      }
    } catch {
      setAdminMsg("Invalid JSON syntax.");
    }
  };

  const exportCsv = () => {
    const header = "MatchID,GW,Home,Away,Status,HomeScore,AwayScore,MyHome,MyAway,Points,ModelPts";
    const rows = data.matches.map((m) =>
      [
        m.id,
        m.gameweekNumber,
        m.homeClub.shortName,
        m.awayClub.shortName,
        m.status,
        m.homeScore ?? "",
        m.awayScore ?? "",
        m.prediction?.predictedHome ?? "",
        m.prediction?.predictedAway ?? "",
        m.prediction?.pointsAwarded ?? "",
        m.prediction?.modelPointsAwarded ?? "",
      ].join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `premcast-pl-${data.season.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const badgeIcons = {
    target: Target,
    flame: Flame,
    crown: Crown,
    zap: Zap,
    trophy: Trophy,
    shield: Shield,
  };

  const maxChartPts = Math.max(
    10,
    ...data.analytics.gwBreakdown.map((g) => Math.max(g.userPoints, g.modelPoints))
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Broadcast Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#37003c]/95 text-white border-b border-white/10 shadow-lg">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00ff85] to-[#04f5ff] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#240028]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-black tracking-tight text-base sm:text-lg truncate">
                  {t.brand}
                </span>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-[#00ff85]">
                  {data.season.name}
                </span>
              </div>
              <p className="text-[10px] text-white/70 truncate">
                {data.user.displayName} · {t.adminOnlyBadge}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
              aria-label={t.common.language}
            >
              <Globe className="w-3.5 h-3.5 text-[#04f5ff]" />
              {locale.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
              aria-label={theme === "dark" ? t.common.light : t.common.dark}
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-[#00ff85]" />
              ) : (
                <Moon className="w-4 h-4 text-[#04f5ff]" />
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
              aria-label={t.nav.logout}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.nav.logout}</span>
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <nav className="max-w-6xl mx-auto px-2 sm:px-4 flex items-center gap-1 overflow-x-auto pb-2 scrollbar-none">
          {(
            [
              { key: "dashboard", label: t.nav.dashboard, icon: Calendar },
              { key: "standings", label: t.nav.standings, icon: Trophy },
              { key: "analytics", label: t.nav.analytics, icon: BarChart3 },
              { key: "season", label: t.nav.season, icon: Sparkles },
              { key: "admin", label: t.nav.admin, icon: Settings },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                activeTab === key
                  ? "bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#240028]"
                  : "text-white/75 hover:text-white hover:bg-white/10"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        {/* TAB 1: GAMEWEEK PREDICTIONS */}
        {activeTab === "dashboard" && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  {t.dashboard.title}
                </h1>
                <p className="text-sm opacity-75 mt-1">{t.dashboard.subtitle}</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="card-surface rounded-xl px-3.5 py-2 text-center">
                  <p className="text-[10px] uppercase font-bold opacity-65">
                    {t.analytics.totalPoints}
                  </p>
                  <p className="text-lg font-black text-[#00b862] dark:text-[#00ff85]">
                    {data.analytics.totalPoints}
                  </p>
                </div>
                <div className="card-surface rounded-xl px-3.5 py-2 text-center">
                  <p className="text-[10px] uppercase font-bold opacity-65">
                    {t.analytics.modelPoints}
                  </p>
                  <p className="text-lg font-black text-[#00a8b5] dark:text-[#04f5ff]">
                    {data.analytics.modelPoints}
                  </p>
                </div>
              </div>
            </div>

            {/* Gameweek selector + filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {data.gameweeks.map((gw) => (
                  <button
                    key={gw.id}
                    type="button"
                    onClick={() => setSelectedGw(gw.number)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer border ${
                      selectedGw === gw.number
                        ? "bg-[#37003c] text-[#00ff85] border-[#00ff85]/60 shadow"
                        : "card-surface hover:border-[#04f5ff]/40"
                    }`}
                  >
                    GW{gw.number}
                    {gw.isCurrent && ` · ${t.dashboard.current}`}
                    {gw.type === "DOUBLE" && " (DGW)"}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {(["all", "pending", "derby"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                      filter === f
                        ? "bg-[#04f5ff] text-[#1a0624]"
                        : "card-surface opacity-75 hover:opacity-100"
                    }`}
                  >
                    {f === "all"
                      ? t.dashboard.filterAll
                      : f === "pending"
                      ? t.dashboard.filterPending
                      : t.dashboard.filterDerby}
                  </button>
                ))}
              </div>
            </div>

            {currentGwObj?.type === "DOUBLE" && (
              <div className="rounded-xl border border-[#04f5ff]/40 bg-[#04f5ff]/10 px-4 py-2.5 text-xs font-bold text-[#04f5ff]">
                {t.dashboard.dgwBadge}
              </div>
            )}

            {/* Pending matches banner */}
            {pendingInGw > 0 ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-amber-500 dark:text-amber-300">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{t.dashboard.pendingAlert(pendingInGw)}</span>
                </div>
                <span className="text-[11px] opacity-80 hidden sm:inline">
                  {t.dashboard.bankerHelp}
                </span>
              </div>
            ) : (
              gwMatches.some((m) => m.status === "SCHEDULED" && !m.isLocked) && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-500 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.dashboard.allPredicted}</span>
                </div>
              )
            )}

            {/* Match cards */}
            <div className="space-y-4">
              {filteredMatches.map((match) => (
                <MatchCard key={match.id} match={match} locale={locale} onSaved={refreshData} />
              ))}
              {filteredMatches.length === 0 && (
                <div className="card-surface rounded-2xl p-10 text-center text-sm opacity-70">
                  {t.analytics.noData}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: OFFICIAL PREMIER LEAGUE STANDINGS */}
        {activeTab === "standings" && (
          <section className="space-y-5">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {t.standings.title}
              </h1>
              <p className="text-sm opacity-75 mt-1">{t.standings.subtitle}</p>
            </div>

            <div className="card-surface rounded-2xl overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead className="bg-[#37003c] text-white uppercase text-[11px] tracking-wider">
                    <tr>
                      <th className="py-3 px-3">{t.standings.pos}</th>
                      <th className="py-3 px-3">{t.standings.club}</th>
                      <th className="py-3 px-2 text-center">{t.standings.played}</th>
                      <th className="py-3 px-2 text-center">{t.standings.won}</th>
                      <th className="py-3 px-2 text-center">{t.standings.drawn}</th>
                      <th className="py-3 px-2 text-center">{t.standings.lost}</th>
                      <th className="py-3 px-2 text-center hidden sm:table-cell">{t.standings.gf}</th>
                      <th className="py-3 px-2 text-center hidden sm:table-cell">{t.standings.ga}</th>
                      <th className="py-3 px-2 text-center">{t.standings.gd}</th>
                      <th className="py-3 px-3 text-center font-black">{t.standings.pts}</th>
                      <th className="py-3 px-3 text-center hidden md:table-cell">{t.standings.form}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.standings.map((row) => {
                      const zoneBorder =
                        row.position <= 4
                          ? "border-l-4 border-l-emerald-400"
                          : row.position === 5
                          ? "border-l-4 border-l-[#04f5ff]"
                          : row.position >= 18
                          ? "border-l-4 border-l-rose-500"
                          : "border-l-4 border-l-transparent";

                      return (
                        <tr
                          key={row.clubId}
                          className={`border-b border-[var(--border-subtle)] hover:bg-[#04f5ff]/5 transition ${zoneBorder}`}
                        >
                          <td className="py-2.5 px-3 font-bold">{row.position}</td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <ClubBadge
                                slug={row.slug}
                                shortName={row.shortName}
                                primaryColor={row.primaryColor}
                                secondaryColor={row.secondaryColor}
                                size="sm"
                              />
                              <span className="font-bold">{row.name}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center">{row.played}</td>
                          <td className="py-2.5 px-2 text-center">{row.won}</td>
                          <td className="py-2.5 px-2 text-center">{row.drawn}</td>
                          <td className="py-2.5 px-2 text-center">{row.lost}</td>
                          <td className="py-2.5 px-2 text-center hidden sm:table-cell">{row.goalsFor}</td>
                          <td className="py-2.5 px-2 text-center hidden sm:table-cell">{row.goalsAgainst}</td>
                          <td className="py-2.5 px-2 text-center font-semibold">
                            {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                          </td>
                          <td className="py-2.5 px-3 text-center font-black text-[#00b862] dark:text-[#00ff85]">
                            {row.points}
                          </td>
                          <td className="py-2.5 px-3 hidden md:table-cell">
                            <div className="flex items-center justify-center gap-1">
                              {row.form.map((r, idx) => (
                                <span
                                  key={idx}
                                  className={`w-4 h-4 rounded-sm text-[9px] font-black flex items-center justify-center ${
                                    r === "W"
                                      ? "bg-emerald-500 text-white"
                                      : r === "D"
                                      ? "bg-amber-500 text-white"
                                      : "bg-rose-500 text-white"
                                  }`}
                                >
                                  {r}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2.5 card-surface-alt flex flex-wrap gap-4 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" /> {t.standings.uclZone}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#04f5ff]" /> {t.standings.uelZone}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> {t.standings.relegationZone}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: ANALYTICS & DUEL VS MODEL */}
        {activeTab === "analytics" && (
          <section className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {t.analytics.title}
              </h1>
              <p className="text-sm opacity-75 mt-1">{t.analytics.subtitle}</p>
            </div>

            <div className="rounded-2xl p-5 bg-gradient-to-r from-[#37003c] to-[#5d0c66] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl border border-[#00ff85]/30">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#00ff85]">
                  {data.analytics.totalPoints > data.analytics.modelPoints
                    ? t.analytics.youLead
                    : data.analytics.totalPoints < data.analytics.modelPoints
                    ? t.analytics.modelLeads
                    : t.analytics.tied}
                </p>
                <p className="text-2xl sm:text-3xl font-black mt-1">
                  {data.analytics.totalPoints} pts <span className="text-white/50 text-lg">vs</span>{" "}
                  <span className="text-[#04f5ff]">{data.analytics.modelPoints} pts</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="bg-white/10 rounded-xl px-4 py-2 text-center">
                  <p className="text-[10px] uppercase opacity-75">{t.analytics.exactHits}</p>
                  <p className="text-xl font-black text-[#00ff85]">{data.analytics.exactCount}</p>
                </div>
                <div className="bg-white/10 rounded-xl px-4 py-2 text-center">
                  <p className="text-[10px] uppercase opacity-75">{t.analytics.accuracy}</p>
                  <p className="text-xl font-black text-[#04f5ff]">{accuracyPct}%</p>
                </div>
              </div>
            </div>

            {/* KPI Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: t.analytics.totalPoints, value: data.analytics.totalPoints, color: "text-[#00ff85]" },
                { label: t.analytics.modelPoints, value: data.analytics.modelPoints, color: "text-[#04f5ff]" },
                { label: t.analytics.avgPerGw, value: data.analytics.avgPerGw, color: "text-amber-400" },
                { label: t.analytics.bestStreak, value: `${data.analytics.bestStreak}`, color: "text-[#ff2882]" },
              ].map((kpi) => (
                <div key={kpi.label} className="card-surface rounded-2xl p-4">
                  <p className="text-xs font-semibold opacity-70">{kpi.label}</p>
                  <p className={`text-2xl font-black mt-1 ${kpi.color}`}>{kpi.value}</p>
                </div>
              ))}
            </div>

            {/* GW Evolution Chart */}
            <div className="card-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-black text-base">{t.analytics.gwEvolution}</h2>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#00ff85]" /> {t.dashboard.myPick}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-[#04f5ff]" /> {t.dashboard.modelPick}
                  </span>
                </div>
              </div>

              {data.analytics.gwBreakdown.length > 0 ? (
                <div className="flex items-end gap-6 h-48 pt-6 border-b border-[var(--border-subtle)] px-2">
                  {data.analytics.gwBreakdown.map((g) => (
                    <div key={g.gwNumber} className="flex-1 flex flex-col items-center gap-2">
                      <div className="w-full max-w-[96px] flex items-end justify-center gap-2 h-36">
                        <div className="flex-1 flex flex-col items-center justify-end h-full">
                          <span className="text-[11px] font-black mb-1">{g.userPoints}</span>
                          <div
                            style={{ height: `${Math.max(8, (g.userPoints / maxChartPts) * 100)}%` }}
                            className="w-full rounded-t-lg bg-gradient-to-t from-[#00b862] to-[#00ff85]"
                          />
                        </div>
                        <div className="flex-1 flex flex-col items-center justify-end h-full">
                          <span className="text-[11px] font-black mb-1 opacity-80">
                            {g.modelPoints}
                          </span>
                          <div
                            style={{ height: `${Math.max(8, (g.modelPoints / maxChartPts) * 100)}%` }}
                            className="w-full rounded-t-lg bg-gradient-to-t from-[#007e8a] to-[#04f5ff]"
                          />
                        </div>
                      </div>
                      <span className="text-xs font-bold opacity-80">{g.gwName}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm opacity-65 py-6 text-center">{t.analytics.noData}</p>
              )}
            </div>

            {/* Streak Badges */}
            <div className="space-y-3">
              <h2 className="font-black text-lg">{t.analytics.badgesTitle}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.analytics.badges.map((b) => {
                  const Icon = badgeIcons[b.icon];
                  return (
                    <div
                      key={b.id}
                      className={`card-surface rounded-2xl p-4 flex items-center gap-3.5 transition ${
                        b.unlocked ? "border-[#00ff85]/50 shadow-md" : "opacity-50 grayscale"
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                          b.unlocked
                            ? "bg-gradient-to-br from-[#00ff85] to-[#04f5ff] text-[#1a0624]"
                            : "card-surface-alt"
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm">
                          {locale === "es" ? b.labelEs : b.labelEn}
                        </p>
                        <p className="text-xs opacity-75">
                          {locale === "es" ? b.descriptionEs : b.descriptionEn}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: SEASON PREDICTIONS */}
        {activeTab === "season" && (
          <section className="space-y-5">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{t.season.title}</h1>
              <p className="text-sm opacity-75 mt-1">{t.season.subtitle}</p>
            </div>

            <div className="card-surface rounded-2xl p-5 sm:p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide mb-2">
                    {t.season.champion}
                  </label>
                  <select
                    value={championId}
                    onChange={(e) =>
                      setChampionId(e.target.value ? Number(e.target.value) : "")
                    }
                    className="w-full card-surface-alt rounded-xl px-4 py-2.5 text-sm font-semibold outline-none focus:ring-2 focus:ring-[#00ff85]"
                  >
                    <option value="">{t.season.selectClub}</option>
                    {data.clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide mb-2">
                    {t.season.goldenBoot}
                  </label>
                  <input
                    type="text"
                    value={goldenBoot}
                    onChange={(e) => setGoldenBoot(e.target.value)}
                    placeholder="Erling Haaland / Mohamed Salah..."
                    maxLength={100}
                    className="w-full card-surface-alt rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#04f5ff]"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wide mb-2">
                  {t.season.top4} ({top4Ids.length}/4)
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.clubs.map((c) => {
                    const selected = top4Ids.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleMultiClub(c.id, top4Ids, setTop4Ids, 4)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
                          selected
                            ? "bg-emerald-500 text-white border-emerald-400"
                            : "card-surface-alt opacity-80 hover:opacity-100"
                        }`}
                      >
                        {c.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wide mb-2">
                  {t.season.relegation} ({relegationIds.length}/3)
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.clubs.map((c) => {
                    const selected = relegationIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          toggleMultiClub(c.id, relegationIds, setRelegationIds, 3)
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
                          selected
                            ? "bg-rose-500 text-white border-rose-400"
                            : "card-surface-alt opacity-80 hover:opacity-100"
                        }`}
                      >
                        {c.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSaveSeason}
                  className="px-5 py-2.5 rounded-xl font-black text-sm bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#1a0624] hover:brightness-110 transition cursor-pointer"
                >
                  {t.season.saveSeason}
                </button>
                {seasonMsg && (
                  <span className="text-xs font-bold text-emerald-400">{seasonMsg}</span>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: ADMIN CONSOLE */}
        {activeTab === "admin" && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{t.admin.title}</h1>
                <p className="text-sm opacity-75 mt-1">{t.admin.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportCsv}
                  className="card-surface px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#04f5ff] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#04f5ff]" />
                  {t.admin.exportCsv}
                </button>
                <button
                  type="button"
                  onClick={handleRecalculateAll}
                  disabled={recalculating}
                  className="px-3.5 py-2 rounded-xl text-xs font-black bg-[#37003c] text-[#00ff85] border border-[#00ff85]/40 inline-flex items-center gap-1.5 hover:brightness-125 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${recalculating ? "animate-spin" : ""}`} />
                  {t.admin.recalculate}
                </button>
              </div>
            </div>

            {adminMsg && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-400">
                {adminMsg}
              </div>
            )}

            <div className="flex items-center gap-2">
              {(["results", "rules", "audit"] as const).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setAdminSubTab(sub)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                    adminSubTab === sub
                      ? "bg-[#04f5ff] text-[#1a0624]"
                      : "card-surface opacity-75 hover:opacity-100"
                  }`}
                >
                  {sub === "results"
                    ? t.admin.resultsTab
                    : sub === "rules"
                    ? t.admin.rulesTab
                    : t.admin.auditTab}
                </button>
              ))}
            </div>

            {adminSubTab === "results" && (
              <div className="space-y-4">
                <div className="card-surface rounded-2xl p-4 space-y-2.5">
                  <textarea
                    rows={3}
                    value={importJson}
                    onChange={(e) => setImportJson(e.target.value)}
                    placeholder={t.admin.importPlaceholder}
                    className="w-full card-surface-alt rounded-xl p-3 text-xs font-mono outline-none focus:ring-2 focus:ring-[#04f5ff]"
                  />
                  <button
                    type="button"
                    onClick={handleImportResults}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#04f5ff]/20 text-[#04f5ff] border border-[#04f5ff]/40 cursor-pointer hover:bg-[#04f5ff]/30"
                  >
                    {t.admin.importBtn}
                  </button>
                </div>

                <div className="space-y-2">
                  {data.matches.map((m) => (
                    <AdminMatchRow
                      key={m.id}
                      match={m}
                      locale={locale}
                      onUpdated={(msg) => {
                        setAdminMsg(msg);
                        refreshData();
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {adminSubTab === "rules" && (
              <form
                onSubmit={handleSaveRules}
                className="card-surface rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {(
                  [
                    ["exactScorePoints", t.admin.exactPts],
                    ["goalDiffPoints", t.admin.gdPts],
                    ["outcomePoints", t.admin.outcomePts],
                    ["derbyBonusPoints", t.admin.derbyBonus],
                    ["bankerMultiplier", t.admin.bankerMult],
                    ["maxBankersPerGameweek", t.admin.maxBanker],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-xs font-bold opacity-80 mb-1">{label}</label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={rulesForm[field]}
                      onChange={(e) =>
                        setRulesForm((prev) => ({ ...prev, [field]: Number(e.target.value) }))
                      }
                      className="w-full card-surface-alt rounded-xl px-3.5 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-[#00ff85]"
                    />
                  </div>
                ))}
                <div className="sm:col-span-2 lg:col-span-3 pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl font-black text-sm bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#1a0624] cursor-pointer"
                  >
                    {t.admin.saveRules}
                  </button>
                </div>
              </form>
            )}

            {adminSubTab === "audit" && (
              <div className="card-surface rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#37003c] text-white uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3">{t.admin.auditDate}</th>
                        <th className="py-2.5 px-3">{t.admin.auditAction}</th>
                        <th className="py-2.5 px-3">{t.admin.auditMatch}</th>
                        <th className="py-2.5 px-3 text-right">{t.admin.auditDelta}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.auditLogs.map((log) => (
                        <tr key={log.id} className="border-b border-[var(--border-subtle)]">
                          <td className="py-2 px-3 opacity-80">
                            {new Date(log.createdAt).toISOString().replace("T", " ").slice(0, 19)}
                          </td>
                          <td className="py-2 px-3 font-bold text-[#04f5ff]">{log.action}</td>
                          <td className="py-2 px-3">{log.matchId ? `#${log.matchId}` : "Season"}</td>
                          <td className="py-2 px-3 text-right font-black">
                            {log.pointsDelta > 0 ? `+${log.pointsDelta}` : log.pointsDelta}
                          </td>
                        </tr>
                      ))}
                      {data.auditLogs.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center opacity-60">
                            {t.admin.emptyAudit}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="py-5 text-center text-[11px] opacity-60 border-t border-[var(--border-subtle)] mt-8">
        {t.brand} · {t.tagline} · Neon PostgreSQL + Vercel
      </footer>
    </div>
  );
}

function AdminMatchRow({
  match,
  locale,
  onUpdated,
}: {
  match: MatchDTO;
  locale: Locale;
  onUpdated: (msg: string) => void;
}) {
  const t = getDictionary(locale);
  const [status, setStatus] = useState(match.status);
  const [homeScore, setHomeScore] = useState(
    match.homeScore !== null ? String(match.homeScore) : ""
  );
  const [awayScore, setAwayScore] = useState(
    match.awayScore !== null ? String(match.awayScore) : ""
  );
  const [isDerby, setIsDerby] = useState(match.isDerby);
  const [saving, setSaving] = useState(false);

  const handleUpdate = async () => {
    setSaving(true);
    const res = await fetch("/api/admin/matches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        matchId: match.id,
        status,
        homeScore: status === "FINISHED" || status === "LIVE" ? Number(homeScore) : null,
        awayScore: status === "FINISHED" || status === "LIVE" ? Number(awayScore) : null,
        isDerby,
      }),
    });
    setSaving(false);
    if (res.ok) {
      onUpdated(`GW${match.gameweekNumber} ${match.homeClub.shortName}-${match.awayClub.shortName} updated.`);
    }
  };

  return (
    <div className="card-surface rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2 min-w-[200px]">
        <span className="px-2 py-0.5 rounded bg-[#37003c] text-[#00ff85] font-black text-[10px]">
          GW{match.gameweekNumber}
        </span>
        <span className="font-bold">
          {match.homeClub.shortName} vs {match.awayClub.shortName}
        </span>
        <span className="opacity-50">#{match.id}</span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as MatchDTO["status"])}
          className="card-surface-alt rounded-lg px-2 py-1 font-bold outline-none"
        >
          <option value="SCHEDULED">SCHEDULED</option>
          <option value="LIVE">LIVE</option>
          <option value="FINISHED">FINISHED</option>
          <option value="POSTPONED">POSTPONED</option>
        </select>

        <input
          type="number"
          min={0}
          max={20}
          disabled={status === "SCHEDULED" || status === "POSTPONED"}
          value={homeScore}
          onChange={(e) => setHomeScore(e.target.value)}
          className="w-12 card-surface-alt rounded-lg px-2 py-1 text-center font-black disabled:opacity-40"
        />
        <span>-</span>
        <input
          type="number"
          min={0}
          max={20}
          disabled={status === "SCHEDULED" || status === "POSTPONED"}
          value={awayScore}
          onChange={(e) => setAwayScore(e.target.value)}
          className="w-12 card-surface-alt rounded-lg px-2 py-1 text-center font-black disabled:opacity-40"
        />

        <label className="inline-flex items-center gap-1 cursor-pointer opacity-80">
          <input
            type="checkbox"
            checked={isDerby}
            onChange={(e) => setIsDerby(e.target.checked)}
          />
          <span>{t.dashboard.derby}</span>
        </label>

        <button
          type="button"
          onClick={handleUpdate}
          disabled={saving}
          className="px-3 py-1 rounded-lg bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#1a0624] font-black cursor-pointer disabled:opacity-50"
        >
          {saving ? "..." : t.admin.updateResult}
        </button>
      </div>
    </div>
  );
}
