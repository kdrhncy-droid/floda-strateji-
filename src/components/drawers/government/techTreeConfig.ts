import React from "react";
import { Coins, FlaskConical, Landmark, Swords } from "lucide-react";
import { TechBranch, TechDefinition } from "../../../types/game";
import { calculateAheadOfTimePenalty } from "../../../engine/researchAndAdvantagesEngine";

import type { AoH3PaintedEmblemId } from "../../common/AoH3PaintedEmblem";

export const BRANCH_EMBLEM_MAP: Record<TechBranch, AoH3PaintedEmblemId> = {
  MILITARY: "army",
  ECONOMY: "gold",
  ADMINISTRATION: "nav_government",
  SCIENCE: "tech",
};

export interface BranchConfig {
  id: TechBranch;
  label: string;
  shortLabel: string;
  mainRowLabel: string;
  specRowLabel: string;
  color: string;
  borderTint: string;
  surfaceTint: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export const BRANCH_CONFIGS: BranchConfig[] = [
  {
    id: "MILITARY",
    label: "Askerî Doktrin",
    shortLabel: "Askerî",
    mainRowLabel: "Kara & Ateş",
    specRowLabel: "Donanma & Lojistik",
    color: "#e0b86e",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: Swords,
  },
  {
    id: "ECONOMY",
    label: "Ekonomi & Üretim",
    shortLabel: "Ekonomi",
    mainRowLabel: "Hazine & Sanayi",
    specRowLabel: "Tarım & Ticaret",
    color: "#d4ab62",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: Coins,
  },
  {
    id: "ADMINISTRATION",
    label: "İdare & Devlet",
    shortLabel: "İdare",
    mainRowLabel: "Merkezi Devlet",
    specRowLabel: "Diplomasi & Hukuk",
    color: "#caa15a",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: Landmark,
  },
  {
    id: "SCIENCE",
    label: "Bilim & Çağ",
    shortLabel: "Bilim",
    mainRowLabel: "Akademi & Kuram",
    specRowLabel: "Tıp & Mühendislik",
    color: "#e6c785",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: FlaskConical,
  },
];

export const ERA_COLUMNS_1440 = [
  { tier: 1, title: "ÇAĞ I", subtitle: "1444 Erken Doktrin" },
  { tier: 2, title: "ÇAĞ II", subtitle: "1520 Teşkilat & Ocak" },
  { tier: 3, title: "ÇAĞ III", subtitle: "1600 İmparatorluk" },
  { tier: 4, title: "ÇAĞ IV", subtitle: "1700 Cihan Hakimiyeti" },
  { tier: 5, title: "ÇAĞ V", subtitle: "1780 Altın Çağ" },
  { tier: 6, title: "ÇAĞ VI", subtitle: "1830 Sanayi Şafağı" },
  { tier: 7, title: "ÇAĞ VII", subtitle: "1890 Endüstri & Buhar" },
  { tier: 8, title: "ÇAĞ VIII", subtitle: "1945 Zırh & Hava" },
  { tier: 9, title: "ÇAĞ IX", subtitle: "1985 Balistik Füze" },
  { tier: 10, title: "ÇAĞ X", subtitle: "2026 Nükleer Füze" },
  { tier: 11, title: "ÇAĞ XI", subtitle: "Uzay & Hipersonik" },
  { tier: 12, title: "ÇAĞ XII", subtitle: "Medeniyet Zirvesi" },
];

export const ERA_COLUMNS_1876 = [
  { tier: 1, title: "ÇAĞ I", subtitle: "1876 Tanzimat & Islahat" },
  { tier: 2, title: "ÇAĞ II", subtitle: "1882 Demiryolu & Telgraf" },
  { tier: 3, title: "ÇAĞ III", subtitle: "1890 Seri Ateşli Topçu" },
  { tier: 4, title: "ÇAĞ IV", subtitle: "1898 Zırhlı Kruvazör" },
  { tier: 5, title: "ÇAĞ V", subtitle: "1905 Erkân-ı Harbiye" },
  { tier: 6, title: "ÇAĞ VI", subtitle: "1910 Drednot & Tayyare" },
  { tier: 7, title: "ÇAĞ VII", subtitle: "1914 Cihan Harbi" },
  { tier: 8, title: "ÇAĞ VIII", subtitle: "1918 Zırhlı & Mekanize" },
  { tier: 9, title: "ÇAĞ IX", subtitle: "1925 Milli Sanayi" },
  { tier: 10, title: "ÇAĞ X", subtitle: "1935 Hava & Radar" },
  { tier: 11, title: "ÇAĞ XI", subtitle: "1945 Atom Çağı" },
  { tier: 12, title: "ÇAĞ XII", subtitle: "Medeniyet Zirvesi" },
];

export const ERA_COLUMNS_1934 = [
  { tier: 1, title: "ÇAĞ I", subtitle: "1934 Silahlanma" },
  { tier: 2, title: "ÇAĞ II", subtitle: "1935 Motorize Ordu" },
  { tier: 3, title: "ÇAĞ III", subtitle: "1937 Hava & Zırh" },
  { tier: 4, title: "ÇAĞ IV", subtitle: "1938 Radar Ağı" },
  { tier: 5, title: "ÇAĞ V", subtitle: "1939 Yıldırım Harbi" },
  { tier: 6, title: "ÇAĞ VI", subtitle: "1940 Topyekûn Savaş" },
  { tier: 7, title: "ÇAĞ VII", subtitle: "1941 Ağır Zırhlılar" },
  { tier: 8, title: "ÇAĞ VIII", subtitle: "1943 Jet & Denizaltı" },
  { tier: 9, title: "ÇAĞ IX", subtitle: "1944 Balistik Roket" },
  { tier: 10, title: "ÇAĞ X", subtitle: "1945 Atom Çağı" },
  { tier: 11, title: "ÇAĞ XI", subtitle: "1946 Soğuk Savaş" },
  { tier: 12, title: "ÇAĞ XII", subtitle: "1948 Süper Güç" },
];

export const ERA_COLUMNS_2026 = [
  { tier: 1, title: "ÇAĞ I", subtitle: "Temel Altyapı" },
  { tier: 2, title: "ÇAĞ II", subtitle: "Modernizasyon" },
  { tier: 3, title: "ÇAĞ III", subtitle: "Süper Güç" },
  { tier: 4, title: "ÇAĞ IV", subtitle: "İleri Teknoloji" },
  { tier: 5, title: "ÇAĞ V", subtitle: "Gelecek Çağı" },
  { tier: 6, title: "ÇAĞ VI", subtitle: "Uzay & Kuantum" },
  { tier: 7, title: "ÇAĞ VII", subtitle: "Hipersonik Ağ" },
  { tier: 8, title: "ÇAĞ VIII", subtitle: "Otonom Ordu" },
  { tier: 9, title: "ÇAĞ IX", subtitle: "Kıtalararası Füze" },
  { tier: 10, title: "ÇAĞ X", subtitle: "2026 Nükleer Füze" },
  { tier: 11, title: "ÇAĞ XI", subtitle: "Yörünge & Füzyon" },
  { tier: 12, title: "ÇAĞ XII", subtitle: "Medeniyet Zirvesi" },
];

export type TreeZoomLevel = 75 | 100 | 115;

export const ZOOM_SPECS: Record<
  TreeZoomLevel,
  {
    minCanvasPx: number;
    railPx: number;
    colMinPx: number;
    cardHeightClass: string;
    titleClass: string;
  }
> = {
  75: {
    minCanvasPx: 1520,
    railPx: 108,
    colMinPx: 146,
    cardHeightClass: "h-[74px]",
    titleClass: "text-[10px]",
  },
  100: {
    minCanvasPx: 1840,
    railPx: 124,
    colMinPx: 174,
    cardHeightClass: "h-[86px]",
    titleClass: "text-[11px]",
  },
  115: {
    minCanvasPx: 2120,
    railPx: 136,
    colMinPx: 198,
    cardHeightClass: "h-[100px]",
    titleClass: "text-xs",
  },
};

export interface TechComputedMeta {
  isUnlocked: boolean;
  isActive: boolean;
  prereqMet: boolean;
  prereqDef: TechDefinition | null;
  savedProg: number;
  currProg: number;
  totalCost: number;
  aot: ReturnType<typeof calculateAheadOfTimePenalty>;
  pct: number;
  estDays: number;
  estMonths: number;
  branchCfg: BranchConfig;
}

export function formatShortTechBadge(tech: TechDefinition): string {
  const firstSegment = tech.effectLabel.split("·")[0]?.trim() ?? tech.effectLabel;
  const compact = firstSegment
    .replace(/Muharebe Gücü/g, "Güç")
    .replace(/Ulusal Savunma Gücü/g, "Savunma")
    .replace(/Ulusal Savunma/g, "Savunma")
    .replace(/Deniz Muharebe Gücü/g, "Donanma")
    .replace(/Deniz Gücü/g, "Donanma")
    .replace(/Vergi Geliri/g, "Vergi")
    .replace(/Üretim Geliri/g, "Üretim")
    .replace(/İç Pazar Ticareti/g, "Ticaret")
    .replace(/Ticaret Geliri/g, "Ticaret")
    .replace(/Araştırma Hızı/g, "Bilim")
    .replace(/İnsan Gücü Tavanı/g, "İG Tavanı")
    .replace(/İnsan Gücü/g, "İG")
    .replace(/Nüfus Artışı/g, "Nüfus")
    .replace(/Asimilasyon Hızı/g, "Asim.")
    .replace(/İkmal Limiti/g, "İkmal")
    .replace(/Vasal Haraç Geliri/g, "Vasal")
    .replace(/Vasal Haracı/g, "Vasal")
    .replace(/Agresif Genişleme Kazanımı/g, "AE")
    .replace(/Çekirdek Dışı Huzursuzluk Artışı/g, "İsyan")
    .replace(/Günlük Enflasyon/g, "Enf.")
    .replace(/Günlük Huzursuzluk/g, "İsyan")
    .replace(/Günlük Diplomasi Puanı/g, "Dip.")
    .replace(/İnşa Süresi/g, "İnşa");
  const unlocksUnit = tech.effectLabel.includes("Nesil");
  return unlocksUnit ? `${compact} · +Birim` : compact;
}
