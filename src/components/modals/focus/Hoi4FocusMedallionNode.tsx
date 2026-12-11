import React, { useState } from "react";
import {
  AlertTriangle,
  Anchor,
  BookOpen,
  Building2,
  Castle,
  Check,
  Coins,
  Crown,
  Factory,
  Flame,
  GitMerge,
  Globe2,
  Hammer,
  Landmark,
  Lock,
  Scale,
  Shield,
  Swords,
  Truck,
} from "lucide-react";
import type { NationalFocusDef } from "../../../data/nationalFocusCatalog";
import { sound } from "../../../utils/soundEngine";
import { getFocusEmblemKind, type FocusEmblemKind } from "./focusVisualMeta";
import { getFocusArtworkUrl } from "./focusMediaCatalog";

export interface Hoi4FocusMedallionNodeProps {
  node: NationalFocusDef;
  isCompleted: boolean;
  isRunning: boolean;
  isSelected: boolean;
  isAvailable: boolean;
  isExcluded: boolean;
  runPct: number;
  progressDays?: number;
  durationDays: number;
  topOutcomeText?: string;
  topRiskText?: string;
  compact?: boolean;
  onSelect: (node: NationalFocusDef) => void;
}

function renderEmblemIcon(kind: FocusEmblemKind, className: string) {
  switch (kind) {
    case "factory":
      return <Factory className={className} />;
    case "cannon":
      return <Flame className={className} />;
    case "city":
      return <Building2 className={className} />;
    case "shipyard":
      return <Anchor className={className} />;
    case "fortress":
      return <Castle className={className} />;
    case "helm":
      return <Shield className={className} />;
    case "supply":
      return <Truck className={className} />;
    case "academy":
      return <BookOpen className={className} />;
    case "sword":
      return <Swords className={className} />;
    case "scale":
      return <Scale className={className} />;
    case "trade":
      return <Coins className={className} />;
    case "globe":
      return <Globe2 className={className} />;
    case "landmark":
      return <Landmark className={className} />;
    case "anvil":
      return <Hammer className={className} />;
    case "crown":
    default:
      return <Crown className={className} />;
  }
}

export const Hoi4FocusMedallionNode: React.FC<Hoi4FocusMedallionNodeProps> = ({
  node,
  isCompleted,
  isRunning,
  isSelected,
  isAvailable,
  isExcluded,
  runPct,
  progressDays = 0,
  durationDays,
  topOutcomeText,
  topRiskText,
  compact = false,
  onSelect,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const emblemKind = getFocusEmblemKind(node.id, node.branch);
  const artworkUrl = getFocusArtworkUrl(node.id, node.branch);
  const isCrossBranch = Boolean(node.crossBranchSources && node.crossBranchSources.length >= 2);
  const hasHighRisk = node.riskWarning?.severity === "HIGH";

  const ringStroke = isRunning
    ? "#f6d992"
    : isCompleted
    ? "#e0b86e"
    : isCrossBranch
    ? "#eab308"
    : isAvailable
    ? "#9fb0c4"
    : "#574a3a";

  const discBg = isRunning
    ? "from-[#4e3819] via-[#2c1e0c] to-[#1a1208] border-[#f6d992]"
    : isCompleted
    ? "from-[#3c2f17] via-[#231b0e] to-[#141008] border-[#d6ab5c]"
    : isCrossBranch
    ? "from-[#352814] via-[#20170b] to-[#120d07] border-[#d6ab5c]/80"
    : isAvailable
    ? "from-[#2d3440] via-[#1c2129] to-[#12161c] border-[#8b9bb0]"
    : "from-[#201a15] via-[#16120e] to-[#0f0c09] border-[#4b3e31]";

  const ribbonStyle = isRunning
    ? "bg-gradient-to-b from-[#6d4f20] to-[#3f2c0f] border-[#f6d992] text-[#fff8e6] shadow-md shadow-[#caa15a]/25"
    : isCompleted
    ? "bg-gradient-to-b from-[#513c1b] to-[#2c200d] border-[#cfa458] text-[#faecc7]"
    : isCrossBranch
    ? "bg-gradient-to-b from-[#3d2e17] to-[#22190c] border-[#d4a857]/85 text-[#faecc7] hover:border-[#f6d992]"
    : isAvailable
    ? "bg-gradient-to-b from-[#2f3642] to-[#1b2028] border-[#7f8fa4] text-[#eef2f6] hover:border-[#e0b86e]"
    : "bg-gradient-to-b from-[#1e1813] to-[#120e0b] border-[#43372b] text-[#8d806f]";

  const emblemColor = isRunning
    ? "text-[#ffe39c]"
    : isCompleted
    ? "text-[#f2cc78]"
    : isAvailable
    ? "text-[#e5edf7]"
    : "text-[#7a6f60]";

  const medalSize = compact ? "w-11 h-11" : "w-14 h-14";
  const iconSize = compact ? "w-4 h-4" : "w-5 h-5";
  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.max(0, Math.min(100, runPct)) / 100) * circumference;

  const imgToneClass = isRunning || isCompleted
    ? "opacity-100"
    : isAvailable
    ? "opacity-90"
    : "opacity-45";

  const secondaryMetric = topRiskText ?? topOutcomeText;

  return (
    <button
      type="button"
      data-testid={`tree-node-${node.id}`}
      aria-pressed={isSelected}
      onClick={() => {
        sound.playClick();
        onSelect(node);
      }}
      className={`group relative flex flex-col items-center cursor-pointer focus-visible:outline-none ${
        compact ? "w-[116px]" : "w-[140px]"
      } ${isExcluded && !isSelected ? "opacity-50" : ""} ${
        isSelected ? "z-20" : "z-10"
      }`}
    >
      {/* Top Circular Painted Medallion with HOI4 Laurel Wreath Ring */}
      <div className={`relative ${medalSize} flex items-center justify-center shrink-0`}>
        <svg
          viewBox="0 0 56 56"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
        >
          <circle
            cx="28"
            cy="28"
            r={radius + 2.5}
            fill="none"
            stroke={ringStroke}
            strokeWidth="1.5"
            strokeDasharray="3 3"
            opacity={isCompleted || isRunning || isCrossBranch ? 0.92 : 0.48}
          />
          {isRunning && (
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 28 28)"
            />
          )}
        </svg>

        {/* Inner Medallion Disc with Painted Artwork */}
        <div
          className={`relative w-[84%] h-[84%] rounded-full border-2 overflow-hidden bg-gradient-to-b ${discBg} flex items-center justify-center ${
            isSelected ? "ring-2 ring-[#f6d992] ring-offset-1 ring-offset-[#110d09]" : ""
          }`}
        >
          {!imgFailed ? (
            <img
              src={artworkUrl}
              alt={node.title}
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setImgFailed(true)}
              className={`w-full h-full object-cover ${imgToneClass}`}
            />
          ) : (
            renderEmblemIcon(emblemKind, `${iconSize} ${emblemColor}`)
          )}
        </div>

        {/* Top-Left Cross-Branch Convergence Pip */}
        {isCrossBranch && (
          <span
            title="Ortak Dal Birleşimi: Birden fazla dalı birleştirir"
            className="absolute -top-0.5 -left-0.5 z-30 w-4 h-4 rounded-full bg-[#2b200e] border border-[#f0c975] text-[#f0c975] flex items-center justify-center"
          >
            <GitMerge className="w-2.5 h-2.5" />
          </span>
        )}

        {/* Top-Right Crisis Risk Warning Badge */}
        {node.riskWarning && (
          <span
            data-testid={`node-risk-badge-${node.id}`}
            title={`${node.riskWarning.title} (%${node.riskWarning.chancePct} risk: ${node.riskWarning.penaltySummary})`}
            className={`absolute -top-0.5 -right-0.5 z-30 px-1 min-w-[16px] h-4 rounded-full border text-[8px] font-mono-num font-extrabold flex items-center justify-center ${
              hasHighRisk
                ? "bg-rose-900 border-rose-400 text-rose-100"
                : "bg-amber-900 border-amber-400 text-amber-100"
            }`}
          >
            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
          </span>
        )}

        {/* Side State Indicator (cleanly above nameplate overlap) */}
        {isCompleted && (
          <span
            aria-label="Tamamlandı"
            className="absolute bottom-2 -right-1 z-30 w-4 h-4 rounded-full bg-emerald-600 border border-[#0f0c09] text-white flex items-center justify-center"
          >
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          </span>
        )}
        {!isCompleted && !isRunning && !isAvailable && (
          <span
            aria-label="Kilitli"
            className="absolute bottom-2 -right-1 z-30 w-4 h-4 rounded-full bg-[#1a140f] border border-[#524334] text-[#9b8d79] flex items-center justify-center"
          >
            <Lock className="w-2.5 h-2.5" />
          </span>
        )}
      </div>

      {/* Overlapping HOI4 Nameplate Bracket (uniform height so SVG bus edges attach flush) */}
      <div
        className={`relative z-20 -mt-2 w-full rounded-[5px] border px-1.5 py-1 text-center flex flex-col justify-between ${
          compact ? "min-h-[44px]" : "min-h-[48px]"
        } ${ribbonStyle} ${isSelected ? "ring-2 ring-[#f6d992]" : ""}`}
      >
        <div
          className={`${
            compact ? "text-[9px]" : "text-[10px]"
          } font-display font-bold leading-tight line-clamp-2`}
        >
          {node.title}
        </div>

        {isRunning ? (
          <div className="mt-0.5 space-y-0.5">
            <div className="text-[8.5px] font-mono-num tabular-nums text-[#ffe6a3] font-bold">
              {progressDays}/{durationDays}g · %{runPct}
            </div>
            <div className="h-1 w-full rounded-full bg-[#120c05] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#d4a34f] to-[#fde68a]"
                style={{ width: `${runPct}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="mt-0.5 flex items-center justify-center gap-1 text-[8.5px] font-mono-num tabular-nums opacity-95 truncate">
            <span className="shrink-0">{durationDays}g</span>
            {secondaryMetric && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`truncate ${
                    topRiskText ? "text-rose-300 font-bold" : "text-current opacity-85"
                  }`}
                >
                  {secondaryMetric}
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </button>
  );
};
