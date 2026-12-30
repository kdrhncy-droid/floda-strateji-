import React, { useMemo, useState } from 'react';
import type { GameModeId, UnitComposition, UnitType } from '../../types/game';
import { formatTroopsShort } from '../../utils/formatters';
import { getRecruitUnitArtwork } from '../drawers/buildingArtwork';
import { buildSixSlotArmyUnitCards } from './armyMiniUnitSlots';

interface ArmyMiniSixCardStripProps {
  units?: UnitComposition;
  totalTroops: number;
  gameMode: GameModeId;
  tier: number;
  containerTestId?: string;
  testIdPrefix?: 'army-mini-card' | 'province-unit-card';
}

const MiniUnitCardArt: React.FC<{
  unitType: UnitType;
  gameMode: GameModeId;
  tier: number;
  alt: string;
  dimmed: boolean;
}> = ({ unitType, gameMode, tier, alt, dimmed }) => {
  const [broken, setBroken] = useState(false);
  const art = getRecruitUnitArtwork(unitType, gameMode, tier);

  return (
    <div
      className="relative w-full h-[34px] sm:h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:h-[32px] overflow-hidden"
      style={{ background: art.fallbackGradient }}
    >
      {!broken && (
        <img
          src={art.src}
          alt={alt}
          loading="eager"
          decoding="sync"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          style={{ objectPosition: art.objectPosition }}
          className={`w-full h-full object-cover transition-transform duration-150 ${
            dimmed ? 'grayscale-[55%] brightness-[0.55]' : 'brightness-[0.98]'
          }`}
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent pointer-events-none"
      />
    </div>
  );
};

/**
 * Compact 6-slot illustrated mini unit deck displayed immediately when tapping an army on the map.
 * Matches grand-strategy instant composition reading (infantry, pike, skirmisher, cavalry/armor, artillery/drone, AA).
 */
export const ArmyMiniSixCardStrip: React.FC<ArmyMiniSixCardStripProps> = ({
  units,
  totalTroops,
  gameMode,
  tier,
  containerTestId = 'selected-army-units-list',
  testIdPrefix = 'army-mini-card',
}) => {
  const cards = useMemo(
    () =>
      buildSixSlotArmyUnitCards({
        units,
        totalTroops,
        gameMode,
        tier,
      }),
    [units, totalTroops, gameMode, tier]
  );

  return (
    <div
      data-testid={containerTestId}
      className="grid grid-cols-6 gap-1"
      role="list"
      aria-label="Ordu birlik dağılımı (6 sınıf)"
    >
      {cards.map((card) => {
        const isActive = card.count > 0;
        const countLabel = isActive ? formatTroopsShort(card.count) : '0';
        const testKey =
          testIdPrefix === 'province-unit-card' && card.key === 'airDrone'
            ? 'air_drone'
            : card.key;
        const tooltip = card.isOverflowSummary
          ? `Diğer Birlikler (${card.fullName}): ${card.count.toLocaleString('tr-TR')} Asker (%${card.sharePct})`
          : `${card.fullName}: ${card.count.toLocaleString('tr-TR')} Asker${
              isActive ? ` (%${card.sharePct})` : ''
            }`;

        return (
          <div
            key={card.key}
            role="listitem"
            data-testid={`${testIdPrefix}-${testKey}`}
            title={tooltip}
            className={`relative rounded-lg overflow-hidden border flex flex-col min-w-0 transition-opacity ${
              isActive
                ? 'bg-[#17120d] border-[#caa15a]/55 shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                : 'bg-[#100d09]/90 border-[#3a2f22]/55 opacity-60'
            }`}
          >
            <MiniUnitCardArt
              unitType={card.unitType}
              gameMode={gameMode}
              tier={tier}
              alt={card.fullName}
              dimmed={!isActive}
            />
            <span
              className={`absolute top-[18px] sm:top-[23px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[16px] inset-x-0.5 text-center font-mono-num tabular-nums text-[10px] sm:text-[10.5px] font-extrabold leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] truncate pointer-events-none ${
                isActive ? 'text-[#faf3e3]' : 'text-[#8c806d]'
              }`}
            >
              {countLabel}
            </span>
            <span
              className={`px-0.5 py-[2.5px] text-center text-[8.5px] sm:text-[9px] font-semibold leading-tight truncate whitespace-nowrap ${
                isActive ? 'text-[#dcc9a4] bg-[#1a140e]' : 'text-[#7c715e] bg-[#0e0b08]'
              }`}
            >
              {card.shortLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
};
