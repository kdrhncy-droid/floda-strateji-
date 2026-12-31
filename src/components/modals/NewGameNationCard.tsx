import React from 'react';
import { Crown, Landmark, MapPin, Sparkles } from 'lucide-react';
import type { Nation, Territory } from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { TerrainPanoramaSvg } from '../illustrations/AoH3Illustrations';
import {
  cleanNationName,
  cleanProvinceName,
  formatNumber,
  formatTroops,
} from '../../utils/formatters';

interface NewGameNationCardProps {
  activeNation: Nation;
  activeTerritory: Territory | null;
  activeStats: { provinces: number; totalGarrison: number; totalGdp: number };
  difficultyPreview: { treasury: number; techCount: number; worldRank: number };
  ideologyName: string;
  religionName: string;
  rulerName: string;
  resourceName: string;
  flavorText: string;
  portraitSrc: string | null;
  portraitObjectPosition?: string;
  portraitImageClassName?: string;
  portraitBroken: boolean;
  onPortraitError: () => void;
}

export const NewGameNationCardDesktop: React.FC<NewGameNationCardProps> = ({
  activeNation,
  activeTerritory,
  activeStats,
  difficultyPreview,
  ideologyName,
  religionName,
  rulerName,
  resourceName,
  flavorText,
  portraitSrc,
  portraitObjectPosition,
  portraitImageClassName,
  portraitBroken,
  onPortraitError,
}) => (
  <aside
    data-testid="new-game-selected-nation-card"
    className="pointer-events-auto hidden landscape:flex md:flex flex-col w-[224px] sm:w-[252px] lg:w-[280px] max-h-full rounded-xl bg-[#15110d]/94 border border-[#c89d54]/55 shadow-2xl backdrop-blur-md overflow-hidden z-20 ml-auto"
  >
    <div className="px-3 py-1.5 bg-gradient-to-r from-[#4b1a1d] via-[#341517] to-[#231412] border-b border-[#c89d54]/45 text-center shrink-0">
      <h2 className="font-display text-xs sm:text-sm font-bold text-[#faf2e0] truncate">
        {cleanNationName(activeNation.name)}
      </h2>
    </div>

    <div className="p-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 space-y-2 [@media(max-height:540px)_and_(orientation:landscape)]:space-y-1.5 overflow-y-auto overscroll-contain flex-1 min-h-0">
      <div className="flex items-stretch gap-2">
        <div className="flex-1 min-w-0 h-[96px] [@media(max-height:540px)_and_(orientation:landscape)]:h-[74px] rounded-lg bg-[#1d1712] border border-[#c89d54]/45 flex items-center justify-center p-1.5 overflow-hidden">
          <NationFlagCanvasBadge
            nationId={activeNation.id}
            flagCode={activeNation.flagCode}
            color={activeNation.color}
            width={92}
            height={60}
          />
        </div>
        <div
          data-testid="new-game-ruler-portrait-frame"
          className="w-[78px] h-[96px] sm:w-[82px] sm:h-[102px] [@media(max-height:540px)_and_(orientation:landscape)]:w-[60px] [@media(max-height:540px)_and_(orientation:landscape)]:h-[74px] shrink-0 rounded-lg bg-[#120e0a] border border-[#c89d54]/55 overflow-hidden relative flex items-center justify-center shadow-md"
        >
          {portraitSrc && !portraitBroken ? (
            <img
              src={portraitSrc}
              alt={rulerName || activeNation.name}
              referrerPolicy="no-referrer"
              onError={onPortraitError}
              style={{ objectPosition: portraitObjectPosition || '50% 15%' }}
              className={`w-full h-full object-cover object-top ${portraitImageClassName || ''}`}
            />
          ) : (
            <Crown className="w-6 h-6 text-[#d6b36c]" />
          )}
        </div>
      </div>

      <div className="py-1 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 border-y border-[#342a1f] space-y-1">
        <div className="flex items-center justify-center gap-1.5 px-1 text-[11px] font-bold text-[#e6c580]">
          <Crown className="w-3 h-3 text-[#d6b36c] shrink-0" />
          <span className="truncate">{rulerName}</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-center pt-1 border-t border-[#2a2219] text-[10px]">
          <div className="min-w-0 flex items-center justify-center gap-1 px-0.5">
            <Landmark className="w-2.5 h-2.5 text-[#d6b36c] shrink-0" />
            <span className="font-bold text-[#f0e4cd] leading-tight">{ideologyName}</span>
          </div>
          <div className="min-w-0 flex items-center justify-center gap-1 px-0.5">
            <Sparkles className="w-2.5 h-2.5 text-[#d6b36c] shrink-0" />
            <span className="font-bold text-[#f0e4cd] leading-tight">{religionName}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-1 text-[10.5px]">
        <span className="font-mono-num font-bold text-[#e6c580]">
          ★ Sıra #{difficultyPreview.worldRank}
        </span>
        <span className="text-[#d6cbb6] truncate flex items-center gap-1 min-w-0">
          <MapPin className="w-3 h-3 text-[#c89d54] shrink-0" />
          <span className="truncate">
            {activeTerritory ? cleanProvinceName(activeTerritory.name) : 'Başkent'}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1 text-center bg-[#1b1510] border border-[#342a1f] rounded-lg py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 px-1">
        <div className="min-w-0">
          <div className="text-[9px] text-[#9e907a]">Eyalet</div>
          <div className="font-mono-num tabular-nums text-[11px] font-extrabold text-[#faf2e0]">
            {activeStats.provinces}
          </div>
        </div>
        <div className="min-w-0 border-l border-[#2e251b]">
          <div className="text-[9px] text-[#9e907a]">Ordu</div>
          <div className="font-mono-num tabular-nums text-[11px] font-extrabold text-[#e48686]">
            {formatTroops(activeStats.totalGarrison)}
          </div>
        </div>
        <div className="min-w-0 border-l border-[#2e251b]">
          <div className="text-[9px] text-[#9e907a]">GSYİH</div>
          <div className="font-mono-num tabular-nums text-[11px] font-extrabold text-[#7ec296]">
            {activeStats.totalGdp}
          </div>
        </div>
        <div className="min-w-0 border-l border-[#2e251b]">
          <div className="text-[9px] text-[#9e907a]">Hazine</div>
          <div className="font-mono-num tabular-nums text-[11px] font-extrabold text-[#e6c580]">
            {formatNumber(difficultyPreview.treasury)}
          </div>
        </div>
      </div>

      <p className="text-[10.5px] leading-snug text-[#cabca3] line-clamp-3 [@media(max-height:540px)_and_(orientation:landscape)]:line-clamp-2">
        {flavorText}
      </p>

      {activeTerritory && (
        <div className="relative h-11 [@media(max-height:540px)_and_(orientation:landscape)]:hidden rounded-lg overflow-hidden border border-[#3a2f22]">
          <TerrainPanoramaSvg
            terrain={activeTerritory.terrain || 'METROPOL'}
            fortLevel={activeTerritory.buildings.fortress}
            isCapital
            className="w-full h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#120e0b]/95 via-[#120e0b]/40 to-transparent flex items-end justify-between px-2 py-1 text-[10px]">
            <span className="font-semibold text-[#e6c580] truncate">{resourceName}</span>
            <span className="font-mono-num text-[#d4c7b0] shrink-0">
              {difficultyPreview.techCount} Teknoloji
            </span>
          </div>
        </div>
      )}
    </div>
  </aside>
);

export const NewGameNationCardPortrait: React.FC<
  Pick<
    NewGameNationCardProps,
    | 'activeNation'
    | 'activeStats'
    | 'difficultyPreview'
    | 'ideologyName'
    | 'religionName'
    | 'rulerName'
    | 'portraitSrc'
    | 'portraitObjectPosition'
    | 'portraitImageClassName'
    | 'portraitBroken'
    | 'onPortraitError'
  >
> = ({
  activeNation,
  activeStats,
  difficultyPreview,
  ideologyName,
  religionName,
  rulerName,
  portraitSrc,
  portraitObjectPosition,
  portraitImageClassName,
  portraitBroken,
  onPortraitError,
}) => (
  <div className="portrait:block hidden px-2.5 pb-1.5 pointer-events-none">
    <div className="pointer-events-auto rounded-xl bg-[#15110d]/95 border border-[#c89d54]/55 p-2.5 shadow-2xl backdrop-blur-md space-y-2">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <NationFlagCanvasBadge
            nationId={activeNation.id}
            flagCode={activeNation.flagCode}
            color={activeNation.color}
            width={42}
            height={28}
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-[#faf2e0] truncate">
              {cleanNationName(activeNation.name)}
            </div>
            <div className="text-[10.5px] text-[#e6c580] font-semibold truncate">
              {rulerName}
            </div>
            <div className="text-[10px] text-[#c7b89c] truncate">
              {ideologyName} · {religionName} · Sıra #{difficultyPreview.worldRank}
            </div>
          </div>
        </div>
        {portraitSrc && !portraitBroken && (
          <div
            data-testid="new-game-ruler-portrait-frame-mobile"
            className="w-[52px] h-[66px] rounded-lg overflow-hidden border border-[#c89d54]/55 bg-[#120e0a] shrink-0 shadow-md"
          >
            <img
              src={portraitSrc}
              alt={rulerName || activeNation.name}
              referrerPolicy="no-referrer"
              onError={onPortraitError}
              style={{ objectPosition: portraitObjectPosition || '50% 15%' }}
              className={`w-full h-full object-cover object-top ${portraitImageClassName || ''}`}
            />
          </div>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1 text-center text-[10px] bg-[#1c1610] rounded-lg py-1 border border-[#342a1f]">
        <div>
          <span className="text-[#9e907a] block">Eyalet</span>
          <strong className="font-mono-num text-[#faf2e0]">{activeStats.provinces}</strong>
        </div>
        <div className="border-l border-[#2e251b]">
          <span className="text-[#9e907a] block">Ordu</span>
          <strong className="font-mono-num text-[#e48686]">
            {formatTroops(activeStats.totalGarrison)}
          </strong>
        </div>
        <div className="border-l border-[#2e251b]">
          <span className="text-[#9e907a] block">GSYİH</span>
          <strong className="font-mono-num text-[#7ec296]">{activeStats.totalGdp}</strong>
        </div>
        <div className="border-l border-[#2e251b]">
          <span className="text-[#9e907a] block">Hazine</span>
          <strong className="font-mono-num text-[#e6c580]">
            {formatNumber(difficultyPreview.treasury)}
          </strong>
        </div>
      </div>
    </div>
  </div>
);
