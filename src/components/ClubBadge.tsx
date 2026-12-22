"use client";

import React from "react";

interface ClubBadgeProps {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  size?: "sm" | "md" | "lg";
}

export function ClubBadge({
  shortName,
  primaryColor,
  secondaryColor,
  size = "md",
}: ClubBadgeProps) {
  const px = size === "sm" ? 28 : size === "lg" ? 48 : 38;
  const fontSize = shortName.length > 3 ? 11 : 13;

  // Choose legible text contrast for light secondary colors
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
      <path
        d="M24 7 L38 12.5 V23.5 C38 32 31.8 38.5 24 41.2 C16.2 38.5 10 32 10 23.5 V12.5 Z"
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1"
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
