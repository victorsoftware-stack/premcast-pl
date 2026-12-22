"use client";

import React, { useState, useEffect } from "react";
import { Sparkles, Zap, Lock, CheckCircle2, Flame, Clock, AlertTriangle } from "lucide-react";
import { ClubBadge } from "./ClubBadge";
import type { MatchDTO } from "@/lib/workspace-data";
import { getDictionary, type Locale } from "@/lib/i18n";

interface MatchCardProps {
  match: MatchDTO;
  locale: Locale;
  onSaved: () => void;
}

function formatCountdown(targetIso: string, nowMs: number): string {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) return "0m";
  const days = Math.floor(diff / (24 * 3600_000));
  const hours = Math.floor((diff % (24 * 3600_000)) / 3600_000);
  const minutes = Math.floor((diff % 3600_000) / 60_000);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function FormDots({ form }: { form: string }) {
  const items = form.toUpperCase().replace(/[^WDL]/g, "").slice(-5).split("");
  return (
    <div className="flex items-center gap-0.5" title={`Form: ${items.join("-")}`}>
      {items.map((r, i) => (
        <span
          key={i}
          className={`w-3.5 h-3.5 rounded-sm text-[9px] font-black flex items-center justify-center ${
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
  );
}

export function MatchCard({ match, locale, onSaved }: MatchCardProps) {
  const t = getDictionary(locale);
  const [homeVal, setHomeVal] = useState<string>(
    match.prediction ? String(match.prediction.predictedHome) : ""
  );
  const [awayVal, setAwayVal] = useState<string>(
    match.prediction ? String(match.prediction.predictedAway) : ""
  );
  const [isBanker, setIsBanker] = useState<boolean>(match.prediction?.isBanker ?? false);
  const [usedAssistant, setUsedAssistant] = useState<boolean>(
    match.prediction?.usedAssistant ?? false
  );
  const [notes, setNotes] = useState<string>(match.prediction?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showInsight, setShowInsight] = useState<boolean>(match.status === "SCHEDULED");

  useEffect(() => {
    setHomeVal(match.prediction ? String(match.prediction.predictedHome) : "");
    setAwayVal(match.prediction ? String(match.prediction.predictedAway) : "");
    setIsBanker(match.prediction?.isBanker ?? false);
    setUsedAssistant(match.prediction?.usedAssistant ?? false);
    setNotes(match.prediction?.notes ?? "");
  }, [match.prediction]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const localKickoff = new Intl.DateTimeFormat(locale === "es" ? "es-CO" : "en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(match.kickoffAt));

  const applySuggestion = () => {
    if (match.isLocked) return;
    setHomeVal(String(match.insight.recommendedHome));
    setAwayVal(String(match.insight.recommendedAway));
    setUsedAssistant(true);
    setFeedback(null);
  };

  const handleSave = async () => {
    const h = Number(homeVal);
    const a = Number(awayVal);
    if (
      homeVal.trim() === "" ||
      awayVal.trim() === "" ||
      !Number.isInteger(h) ||
      !Number.isInteger(a) ||
      h < 0 ||
      h > 20 ||
      a < 0 ||
      a > 20
    ) {
      setFeedback({ type: "err", text: "0 - 20" });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: match.id,
          predictedHome: h,
          predictedAway: a,
          isBanker,
          usedAssistant,
          confidence: match.insight.confidence,
          notes: notes.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || t.dashboard.saveError });
      } else {
        setFeedback({ type: "ok", text: t.dashboard.saved });
        onSaved();
      }
    } catch {
      setFeedback({ type: "err", text: t.dashboard.saveError });
    } finally {
      setSaving(false);
    }
  };

  const outcomeBadge = (() => {
    if (!match.prediction?.isScored || !match.prediction.outcomeType) return null;
    const map: Record<string, { label: string; cls: string }> = {
      EXACT: { label: t.dashboard.exact, cls: "bg-[#00ff85] text-[#1a0624]" },
      GOAL_DIFF: { label: t.dashboard.goalDiff, cls: "bg-[#04f5ff] text-[#1a0624]" },
      OUTCOME: { label: t.dashboard.outcome, cls: "bg-indigo-500 text-white" },
      MISS: { label: t.dashboard.miss, cls: "bg-rose-500/20 text-rose-400 border border-rose-500/30" },
    };
    return map[match.prediction.outcomeType] ?? null;
  })();

  const confidenceColor =
    match.insight.confidence === "HIGH"
      ? "text-emerald-400 bg-emerald-500/15 border-emerald-500/30"
      : match.insight.confidence === "MEDIUM"
      ? "text-amber-400 bg-amber-500/15 border-amber-500/30"
      : "text-rose-400 bg-rose-500/15 border-rose-500/30";

  return (
    <div
      className={`card-surface rounded-2xl overflow-hidden transition hover:border-[#04f5ff]/40 ${
        isBanker ? "ring-2 ring-[#00ff85]/70" : ""
      }`}
    >
      {/* Top bar */}
      <div className="px-4 py-2.5 card-surface-alt flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold opacity-85">{localKickoff}</span>
          <span className="text-[10px] opacity-55">({t.dashboard.kickoffLocal})</span>
          {match.isDerby && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ff2882]/15 text-[#ff2882] border border-[#ff2882]/30">
              <Flame className="w-3 h-3" />
              {match.derbyName || t.dashboard.derby}
            </span>
          )}
          {match.postponedFromGw && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
              DGW · GW{match.postponedFromGw} → GW{match.gameweekNumber}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {match.status === "FINISHED" && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-400">
              {t.dashboard.finished}
            </span>
          )}
          {match.status === "POSTPONED" && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/15 text-amber-400">
              <AlertTriangle className="w-3 h-3" />
              {t.dashboard.postponed}
            </span>
          )}
          {match.status === "SCHEDULED" && !match.isLocked && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#04f5ff]/15 text-[#04f5ff]">
              <Clock className="w-3 h-3" />
              {t.dashboard.lockCountdown}: {formatCountdown(match.kickoffAt, nowMs)}
            </span>
          )}
          {match.status === "SCHEDULED" && match.isLocked && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400">
              <Lock className="w-3 h-3" />
              {t.dashboard.locked}
            </span>
          )}
          {match.prediction?.isBanker && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#00ff85] text-[#1a0624]">
              <Zap className="w-3 h-3" />
              x2
            </span>
          )}
        </div>
      </div>

      {/* Main Match Row */}
      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Home Club */}
          <div className="flex items-center justify-between md:justify-end gap-3">
            <div className="md:text-right">
              <p className="font-bold text-sm sm:text-base leading-tight">{match.homeClub.name}</p>
              <div className="flex md:justify-end items-center gap-2 mt-1">
                <FormDots form={match.homeClub.formString} />
              </div>
            </div>
            <ClubBadge
              slug={match.homeClub.slug}
              shortName={match.homeClub.shortName}
              primaryColor={match.homeClub.primaryColor}
              secondaryColor={match.homeClub.secondaryColor}
            />
          </div>

          {/* Score / Inputs */}
          <div className="flex flex-col items-center justify-center gap-2">
            {match.status === "FINISHED" && match.homeScore !== null && match.awayScore !== null ? (
              <div className="flex flex-col items-center">
                <div className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#37003c] to-[#560b5d] text-white font-black text-2xl tracking-wider shadow-md border border-white/10">
                  {match.homeScore} – {match.awayScore}
                </div>
                {match.prediction && (
                  <div className="flex items-center gap-2 mt-2 flex-wrap justify-center">
                    <span className="text-[11px] opacity-80">
                      {t.dashboard.myPick}:{" "}
                      <strong>
                        {match.prediction.predictedHome}-{match.prediction.predictedAway}
                      </strong>
                    </span>
                    {outcomeBadge && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${outcomeBadge.cls}`}>
                        {outcomeBadge.label} · +{match.prediction.pointsAwarded} {t.dashboard.points}
                      </span>
                    )}
                    <span className="text-[10px] opacity-65">
                      {t.dashboard.vsModel}: {match.prediction.modelPointsAwarded} {t.dashboard.points}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  disabled={match.isLocked}
                  value={homeVal}
                  onChange={(e) => {
                    setHomeVal(e.target.value);
                    setFeedback(null);
                  }}
                  aria-label={`${match.homeClub.name} goals`}
                  placeholder="-"
                  className="w-14 h-12 rounded-xl card-surface-alt text-center text-xl font-black outline-none focus:ring-2 focus:ring-[#00ff85] disabled:opacity-50"
                />
                <span className="font-black opacity-50">:</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  disabled={match.isLocked}
                  value={awayVal}
                  onChange={(e) => {
                    setAwayVal(e.target.value);
                    setFeedback(null);
                  }}
                  aria-label={`${match.awayClub.name} goals`}
                  placeholder="-"
                  className="w-14 h-12 rounded-xl card-surface-alt text-center text-xl font-black outline-none focus:ring-2 focus:ring-[#00ff85] disabled:opacity-50"
                />
              </div>
            )}
          </div>

          {/* Away Club */}
          <div className="flex items-center justify-between md:justify-start gap-3 flex-row-reverse md:flex-row">
            <ClubBadge
              slug={match.awayClub.slug}
              shortName={match.awayClub.shortName}
              primaryColor={match.awayClub.primaryColor}
              secondaryColor={match.awayClub.secondaryColor}
            />
            <div className="text-left">
              <p className="font-bold text-sm sm:text-base leading-tight">{match.awayClub.name}</p>
              <div className="flex items-center gap-2 mt-1">
                <FormDots form={match.awayClub.formString} />
              </div>
            </div>
          </div>
        </div>

        {/* Action controls for editable fixtures */}
        {!match.isLocked && (
          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={applySuggestion}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#04f5ff]/15 text-[#04f5ff] border border-[#04f5ff]/30 hover:bg-[#04f5ff]/25 transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {t.dashboard.useSuggestion}: {match.insight.recommendedHome}-{match.insight.recommendedAway}
              </button>

              <button
                type="button"
                onClick={() => setIsBanker((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition inline-flex items-center gap-1.5 cursor-pointer ${
                  isBanker
                    ? "bg-[#00ff85] text-[#1a0624] border-[#00ff85]"
                    : "card-surface-alt opacity-80 hover:opacity-100"
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {t.dashboard.bankerBtn}
              </button>

              <button
                type="button"
                onClick={() => setShowInsight((s) => !s)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold opacity-75 hover:opacity-100 cursor-pointer"
              >
                {showInsight ? "▲" : "▼"} Poisson AI
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={280}
                placeholder={t.dashboard.notesPlaceholder}
                className="hidden sm:block w-44 card-surface-alt rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-1 focus:ring-[#04f5ff]"
              />
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-1.5 rounded-lg text-xs font-black bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#1a0624] hover:brightness-110 transition disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {saving ? "..." : t.dashboard.savePrediction}
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <p
            className={`mt-2 text-xs font-semibold ${
              feedback.type === "ok" ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {feedback.text}
          </p>
        )}

        {/* Statistical Prediction Assistant Box */}
        {showInsight && (
          <div className="mt-4 rounded-xl card-surface-alt p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#04f5ff]" />
                <span className="text-xs font-bold uppercase tracking-wide">
                  {t.dashboard.modelPick}: {match.insight.recommendedHome} – {match.insight.recommendedAway}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${confidenceColor}`}>
                  {t.dashboard.confidence}:{" "}
                  {match.insight.confidence === "HIGH"
                    ? t.dashboard.high
                    : match.insight.confidence === "MEDIUM"
                    ? t.dashboard.medium
                    : t.dashboard.low}{" "}
                  ({match.insight.confidenceScore}%)
                </span>
                {match.insight.bankerRecommended && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#00ff85]/15 text-[#00ff85] border border-[#00ff85]/40">
                    ★ Banker
                  </span>
                )}
              </div>
            </div>

            {/* 1X2 Probability bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>
                  1 · {match.homeClub.shortName} {match.insight.homeWinProb}%
                </span>
                <span>X · {match.insight.drawProb}%</span>
                <span>
                  2 · {match.awayClub.shortName} {match.insight.awayWinProb}%
                </span>
              </div>
              <div className="h-2.5 rounded-full overflow-hidden flex bg-black/20">
                <div
                  style={{ width: `${match.insight.homeWinProb}%` }}
                  className="bg-emerald-400 transition-all"
                />
                <div
                  style={{ width: `${match.insight.drawProb}%` }}
                  className="bg-amber-400 transition-all"
                />
                <div
                  style={{ width: `${match.insight.awayWinProb}%` }}
                  className="bg-[#04f5ff] transition-all"
                />
              </div>
            </div>

            {/* Secondary metrics */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-85 pt-0.5">
              <div className="flex items-center gap-3 flex-wrap">
                <span>
                  {t.dashboard.expectedGoals}:{" "}
                  <strong>
                    {match.insight.expectedHomeGoals} – {match.insight.expectedAwayGoals}
                  </strong>
                </span>
                <span>
                  {t.dashboard.btts}: <strong>{match.insight.bttsProb}%</strong>
                </span>
                <span>
                  {t.dashboard.over25}: <strong>{match.insight.over25Prob}%</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="opacity-70">{t.dashboard.topScores}:</span>
                {match.insight.topScores.map((sc) => (
                  <span
                    key={`${sc.home}-${sc.away}`}
                    className="px-1.5 py-0.5 rounded bg-black/15 dark:bg-white/10 font-bold"
                  >
                    {sc.home}-{sc.away} ({sc.probability}%)
                  </span>
                ))}
              </div>
            </div>

            <p className="text-[11px] italic opacity-75">
              {locale === "es" ? match.insight.edgeSummaryEs : match.insight.edgeSummaryEn}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
