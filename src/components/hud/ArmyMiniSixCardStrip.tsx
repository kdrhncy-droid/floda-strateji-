import React, { useMemo, useState } from 'react';
import type { GameModeId, Nation, UnitComposition, UnitTemplate, UnitType } from '../../types/game';
import { getRecruitableTemplatesForCategory } from '../../engine/unitTemplates';
import { useGameStore } from '../../store/useGameStore';
import { formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { getRecruitUnitArtwork } from '../drawers/buildingArtwork';
import { getUnitVisualAsset } from '../drawers/unitVisualLibrary';
import { buildSixSlotArmyUnitCards } from './armyMiniUnitSlots';

interface ArmyMiniSixCardStripProps {
  units?: UnitComposition;
  totalTroops: number;
  gameMode: GameModeId;
  tier: number;
  ownerNation?: Nation | null;
  containerTestId?: string;
  testIdPrefix?: 'army-mini-card' | 'province-unit-card';
  onUnitCardClick?: (unitType: UnitType) => void;
}

const MiniUnitCardArt: React.FC<{
  unitType: UnitType;
  gameMode: GameModeId;
  tier: number;
  alt: string;
  dimmed: boolean;
  customTemplate?: UnitTemplate | null;
}> = ({ unitType, gameMode, tier, alt, dimmed, customTemplate }) => {
  const [broken, setBroken] = useState(false);
  const art = customTemplate
    ? getUnitVisualAsset(customTemplate.iconKey, customTemplate.category, gameMode)
    : getRecruitUnitArtwork(unitType, gameMode, tier);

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
 * When `onUnitCardClick` is supplied (player-owned armies), tapping any unit image jumps directly
 * to the recruitment panel focused on that exact unit class.
 */
export const ArmyMiniSixCardStrip: React.FC<ArmyMiniSixCardStripProps> = ({
  units,
  totalTroops,
  gameMode,
  tier,
  ownerNation,
  containerTestId = 'selected-army-units-list',
  testIdPrefix = 'army-mini-card',
  onUnitCardClick,
}) => {
  const storePlayerNation = useGameStore((s) => s.nations[s.playerNationId]);
  const resolvedNation = ownerNation ?? (onUnitCardClick ? storePlayerNation : null);

  const customByUnitType = useMemo(() => {
    const map: Partial<Record<UnitType, UnitTemplate>> = {};
    if (!resolvedNation) return map;
    const infTpl = getRecruitableTemplatesForCategory(resolvedNation, 'infantry', gameMode)[0];
    const tnkTpl = getRecruitableTemplatesForCategory(resolvedNation, 'tank', gameMode)[0];
    if (infTpl) map.infantry = infTpl;
    if (tnkTpl) map.armor = tnkTpl;
    return map;
  }, [resolvedNation, gameMode]);

  const cards = useMemo(
    () =>
      buildSixSlotArmyUnitCards({
        units,
        totalTroops,
        gameMode,
        tier,
      }).map((card) => {
        const custom = !card.isOverflowSummary ? customByUnitType[card.unitType] : undefined;
        if (!custom) return card;
        return {
          ...card,
          shortLabel: custom.name,
          fullName: custom.name,
        };
      }),
    [units, totalTroops, gameMode, tier, customByUnitType]
  );

  const hasActiveUnitClass = cards.some((card) => card.count > 0);

  return (
    <div
      data-testid={containerTestId}
      className="grid grid-cols-6 gap-1 [@media(max-height:540px)_and_(orientation:landscape)]:flex [@media(max-height:540px)_and_(orientation:landscape)]:items-stretch [@media(max-height:540px)_and_(orientation:landscape)]:gap-1"
      role="list"
      aria-label="Ordu birlik dağılımı (6 sınıf)"
    >
      {cards.map((card) => {
        const isActive = card.count > 0;
        const countLabel = !isActive
          ? '0'
          : card.count >= 1000
          ? `${formatTroopsShort(card.count)}B`
          : String(Math.round(card.count));
        const customTpl = !card.isOverflowSummary ? customByUnitType[card.unitType] : undefined;
        const testKey =
          testIdPrefix === 'province-unit-card' && card.key === 'airDrone'
            ? 'air_drone'
            : card.key;
        const baseTooltip = card.isOverflowSummary
          ? `Diğer Birlikler (${card.fullName}): ${card.count.toLocaleString('tr-TR')} Asker (%${card.sharePct})`
          : `${card.fullName}: ${card.count.toLocaleString('tr-TR')} Asker${
              isActive ? ` (%${card.sharePct})` : ''
            }`;
        const tooltip = onUnitCardClick
          ? `${baseTooltip} · Asker basmak için dokun`
          : baseTooltip;
        const mobileZeroHideCls =
          !isActive && hasActiveUnitClass
            ? ' [@media(max-height:540px)_and_(orientation:landscape)]:hidden'
            : '';

        const cardBody = (
          <>
            <MiniUnitCardArt
              unitType={card.unitType}
              gameMode={gameMode}
              tier={tier}
              alt={card.fullName}
              dimmed={!isActive}
              customTemplate={customTpl}
            />
            {onUnitCardClick && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#14100c]/85 border border-[#caa15a]/70 text-[#f3d285] text-[9px] font-black leading-none flex items-center justify-center pointer-events-none"
              >
                +
              </span>
            )}
            <span
              className={`absolute top-[18px] sm:top-[23px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[14px] inset-x-0.5 text-center font-mono-num tabular-nums text-[10px] sm:text-[10.5px] font-extrabold leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] truncate pointer-events-none ${
                isActive ? 'text-[#faf3e3]' : 'text-[#8c806d]'
              }`}
            >
              {countLabel}
            </span>
            <span
              className={`px-0.5 py-[2.5px] [@media(max-height:540px)_and_(orientation:landscape)]:py-[1.5px] text-center text-[8.5px] sm:text-[9px] font-semibold leading-tight truncate whitespace-nowrap w-full ${
                isActive ? 'text-[#dcc9a4] bg-[#1a140e]' : 'text-[#7c715e] bg-[#0e0b08]'
              }`}
            >
              {card.shortLabel}
            </span>
          </>
        );

        const cardClass = `relative rounded-lg overflow-hidden border flex flex-col min-w-0 transition-all [@media(max-height:540px)_and_(orientation:landscape)]:flex-1 [@media(max-height:540px)_and_(orientation:landscape)]:max-w-[78px] ${
          isActive
            ? 'bg-[#17120d] border-[#caa15a]/55 shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
            : 'bg-[#100d09]/90 border-[#3a2f22]/55 opacity-70'
        } ${
          onUnitCardClick
            ? 'cursor-pointer hover:border-[#f3d285] hover:opacity-100 active:scale-[0.97] text-left p-0'
            : ''
        }${mobileZeroHideCls}`;

        if (onUnitCardClick) {
          return (
            <button
              key={card.key}
              type="button"
              role="listitem"
              data-testid={`${testIdPrefix}-${testKey}`}
              title={tooltip}
              aria-label={`${card.fullName} asker bas (${countLabel})`}
              onClick={() => {
                sound.playClick();
                onUnitCardClick(card.unitType);
              }}
              className={cardClass}
            >
              {cardBody}
            </button>
          );
        }

        return (
          <div
            key={card.key}
            role="listitem"
            data-testid={`${testIdPrefix}-${testKey}`}
            title={tooltip}
            className={cardClass}
          >
            {cardBody}
          </div>
        );
      })}
      {onUnitCardClick && hasActiveUnitClass && cards.some((card) => card.count === 0) && (
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            const firstEmpty = cards.find((card) => card.count === 0) ?? cards[0];
            onUnitCardClick(firstEmpty.unitType);
          }}
          aria-label="Yeni birlik sınıfı eğit"
          className="hidden [@media(max-height:540px)_and_(orientation:landscape)]:flex items-center justify-center px-2 rounded-lg border border-dashed border-[#caa15a]/55 bg-[#17120d]/90 hover:bg-[#241b13] text-[9.5px] font-bold text-[#e6c580] shrink-0 whitespace-nowrap cursor-pointer"
        >
          + Birlik
        </button>
      )}
    </div>
  );
};
