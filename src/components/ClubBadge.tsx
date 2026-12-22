"use client";

import React, { useState } from "react";

interface ClubBadgeProps {
  slug?: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  size?: "sm" | "md" | "lg";
}

const SVG_CREST_SLUGS = new Set(["arsenal"]);

// Map short names to slugs as a fallback when slug prop isn't supplied
const SHORT_NAME_TO_SLUG: Record<string, string> = {
  ARS: "arsenal",
  AVL: "aston-villa",
  BOU: "bournemouth",
  BRE: "brentford",
  BHA: "brighton",
  CHE: "chelsea",
  CRY: "crystal-palace",
  EVE: "everton",
  FUL: "fulham",
  IPS: "ipswich-town",
  LEI: "leicester-city",
  LIV: "liverpool",
  MCI: "manchester-city",
  MUN: "manchester-united",
  NEW: "newcastle-united",
  NFO: "nottingham-forest",
  SOU: "southampton",
  TOT: "tottenham",
  WHU: "west-ham",
  WOL: "wolves",
};

export function ClubBadge({
  slug,
  shortName,
  primaryColor,
  secondaryColor,
  size = "md",
}: ClubBadgeProps) {
  const [imgError, setImgError] = useState(false);

  const px = size === "sm" ? 28 : size === "lg" ? 48 : 38;
  const resolvedSlug = slug || SHORT_NAME_TO_SLUG[shortName.toUpperCase()];
  const ext = resolvedSlug && SVG_CREST_SLUGS.has(resolvedSlug) ? "svg" : "png";
  const src = resolvedSlug ? `/crests/${resolvedSlug}.${ext}` : null;

  if (src && !imgError) {
    return (
      <div
        style={{ width: px + 4, height: px + 4 }}
        className="shrink-0 rounded-full bg-white/95 dark:bg-white/90 p-1 flex items-center justify-center shadow-sm ring-1 ring-black/10"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={shortName}
          width={px}
          height={px}
          loading="lazy"
          className="w-full h-full object-contain select-none"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  // Fallback monogram shield
  const fontSize = shortName.length > 3 ? 11 : 13;
  const lightPrimary = ["#FDB913", "#FBE122", "#FDBE11", "#6CABDD", "#FFFFFF"].includes(
    primaryColor.toUpperCase()
  );
  const textColor = lightPrimary ? "#160B24" : "#FFFFFF";

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 48 48"
      className="shrink-0 drop-shadow-sm"
      role="img"
      aria-label={shortName}
    >
      <path
        d="M24 3 L42 10 V24 C42 35 34 42.5 24 45.5 C14 42.5 6 35 6 24 V10 Z"
        fill={primaryColor}
        stroke={secondaryColor}
        strokeWidth="2.8"
      />
      <text
        x="24"
        y="28.5"
        textAnchor="middle"
        fill={textColor}
        fontSize={fontSize}
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.5"
      >
        {shortName.slice(0, 3).toUpperCase()}
      </text>
    </svg>
  );
}
