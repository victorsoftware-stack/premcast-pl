"use client";

import React, { useState, useEffect } from "react";
import { ShieldCheck, Moon, Sun, Globe, Lock, ArrowRight } from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n";

export function LoginView() {
  const [locale, setLocale] = useState<Locale>("es");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const t = getDictionary(locale);

  useEffect(() => {
    const savedLocale = localStorage.getItem("premcast_locale");
    if (savedLocale === "en" || savedLocale === "es") setLocale(savedLocale);

    const savedTheme = localStorage.getItem("premcast_theme");
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;
    const initialTheme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : prefersDark ? "dark" : "light";
    setTheme(initialTheme);
    document.documentElement.classList.toggle("dark", initialTheme === "dark");
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("premcast_theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const toggleLocale = () => {
    const next: Locale = locale === "es" ? "en" : "es";
    setLocale(next);
    localStorage.setItem("premcast_locale", next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (res.status === 429) {
        setError(t.auth.rateLimited);
        setLoading(false);
        return;
      }

      if (!res.ok) {
        setError(t.auth.invalid);
        setLoading(false);
        return;
      }

      window.location.href = "/";
    } catch {
      setError(t.common.error);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#37003c] to-[#6f0a78] flex items-center justify-center border border-[#00ff85]/40 shadow-lg">
            <ShieldCheck className="w-5 h-5 text-[#00ff85]" />
          </div>
          <div>
            <p className="font-black tracking-tight text-lg leading-none">{t.brand}</p>
            <p className="text-[11px] uppercase tracking-widest opacity-70 mt-0.5">
              Premier League · {t.adminOnlyBadge}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLocale}
            className="card-surface px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 hover:border-[#04f5ff]/60 transition cursor-pointer"
            aria-label={t.common.language}
          >
            <Globe className="w-3.5 h-3.5 text-[#04f5ff]" />
            {locale.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="card-surface p-2 rounded-lg hover:border-[#00ff85]/60 transition cursor-pointer"
            aria-label={theme === "dark" ? t.common.light : t.common.dark}
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-[#00ff85]" />
            ) : (
              <Moon className="w-4 h-4 text-[#37003c]" />
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center py-10">
        <div className="w-full max-w-md card-surface rounded-2xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#37003c] via-[#04f5ff] to-[#00ff85]" />

          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#37003c] text-[#00ff85] mb-3">
              <Lock className="w-3 h-3" />
              {t.adminOnlyBadge}
            </span>
            <h1 className="text-2xl font-black tracking-tight">{t.auth.title}</h1>
            <p className="text-sm opacity-75 mt-1">{t.auth.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wide opacity-80 mb-1.5">
                {t.auth.email}
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@premcast.local"
                className="w-full card-surface-alt rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#04f5ff] transition"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wide opacity-80 mb-1.5">
                {t.auth.password}
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full card-surface-alt rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#04f5ff] transition"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-[#00ff85] to-[#04f5ff] text-[#1a0624] flex items-center justify-center gap-2 hover:brightness-110 transition disabled:opacity-60 cursor-pointer shadow-lg"
            >
              {loading ? t.common.loading : t.auth.submit}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs opacity-60 pb-2">
        {t.brand} · {t.tagline}
      </footer>
    </div>
  );
}
