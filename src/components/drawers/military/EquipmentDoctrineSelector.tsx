import React from 'react';
import { Check, Info } from 'lucide-react';
import type { EquipmentDoctrineId, GameModeId, Nation } from '../../../types/game';
import type { NationIndustrialEquipmentProfile } from '../../../engine/industrialEquipmentEngine';
import { getEquipmentLabelsForMode } from '../../../engine/industrialEquipmentEngine';
import {
  EQUIPMENT_DOCTRINES,
  getDoctrineDisplayTitle,
  getEquipmentDoctrineSpec,
} from '../../../engine/tacticalCombatEngine';
import { useGameStore } from '../../../store/useGameStore';
import { sound } from '../../../utils/soundEngine';
import {
  DOCTRINE_ARTWORK,
  DOCTRINE_PLAIN_GUIDE,
  EQUIPMENT_ARTWORK,
} from './equipmentArtwork';

interface EquipmentDoctrineSelectorProps {
  playerNation: Nation;
  gameMode: GameModeId;
  profile: NationIndustrialEquipmentProfile;
}

export const EquipmentDoctrineSelector: React.FC<EquipmentDoctrineSelectorProps> = ({
  playerNation,
  gameMode,
  profile,
}) => {
  const updateEquipmentDoctrine = useGameStore((s) => s.updateEquipmentDoctrine);
  const activeDoctrineId: EquipmentDoctrineId = playerNation.equipmentDoctrine ?? 'BALANCED';
  const activeSpec = getEquipmentDoctrineSpec(activeDoctrineId);
  const labels = getEquipmentLabelsForMode(gameMode);

  const handleSelect = (doctrineId: EquipmentDoctrineId) => {
    if (doctrineId === activeDoctrineId) return;
    sound.playTabSwitch();
    updateEquipmentDoctrine(doctrineId);
  };

  const coachMessage =
    profile.status === 'CRITICAL'
      ? `Silah depon kritik seviyede (%${profile.readinessPct}) — ordun yarı güçle savaşıyor. Aşağıdan Askerî Fabrika payını yükselt.`
      : profile.status === 'LOW'
      ? `Teçhizat azalıyor (%${profile.readinessPct}). Yeni asker basmadan önce Askerî Fabrika payını artırman önerilir.`
      : profile.status === 'SURPLUS'
      ? `Depoların tam dolu (%${profile.readinessPct}) — ordun savaşlarda +%16 ekstra güçle vuruyor.`
      : `Silah durumun dengeli (%${profile.readinessPct}). Savaş tarzına göre aşağıdan doktrinini seçebilirsin.`;

  const coachBorder =
    profile.status === 'CRITICAL'
      ? 'border-rose-500/45 bg-rose-950/35 text-rose-100'
      : profile.status === 'LOW'
      ? 'border-amber-500/40 bg-amber-950/30 text-amber-100'
      : profile.status === 'SURPLUS'
      ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-100'
      : 'border-[#caa15a]/30 bg-[#17120c] text-[#e5d8be]';

  const lightEnough = profile.currentLight >= profile.targetLightReserve * 0.85;
  const heavyEnough = profile.currentHeavy >= profile.targetHeavyReserve * 0.85;

  return (
    <section
      data-testid="equipment-doctrine-selector"
      className="space-y-2.5 mb-3"
    >
      {/* Visual 2-card Equipment Stockpile Showcase (mobile-first 2-col) */}
      <div className="grid grid-cols-2 gap-2">
        <div className="overflow-hidden rounded-lg border border-[#caa15a]/30 bg-[#120e09]">
          <div className="relative h-14 w-full overflow-hidden">
            <img
              src={EQUIPMENT_ARTWORK.light}
              alt={labels.lightLabel}
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#120e09] via-[#120e09]/45 to-transparent" />
            <div className="absolute bottom-1 left-2 right-2 flex items-baseline justify-between gap-1">
              <span className="text-[11px] font-bold text-[#faf2e0] truncate">
                {labels.lightShort}
              </span>
              <span className="text-[11px] font-mono-num font-bold text-amber-300">
                {profile.currentLight.toLocaleString('tr-TR')}
              </span>
            </div>
          </div>
          <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] border-t border-white/8">
            <span className={lightEnough ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
              {lightEnough ? 'Piyadene Yeterli' : 'Stok Azaldı'}
            </span>
            <span className="font-mono-num text-[#cbbca1]">
              {profile.netDailyLight >= 0 ? '+' : ''}
              {profile.netDailyLight}/gün
            </span>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#caa15a]/30 bg-[#120e09]">
          <div className="relative h-14 w-full overflow-hidden">
            <img
              src={EQUIPMENT_ARTWORK.heavy}
              alt={labels.heavyLabel}
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#120e09] via-[#120e09]/45 to-transparent" />
            <div className="absolute bottom-1 left-2 right-2 flex items-baseline justify-between gap-1">
              <span className="text-[11px] font-bold text-[#faf2e0] truncate">
                {labels.heavyShort}
              </span>
              <span className="text-[11px] font-mono-num font-bold text-amber-300">
                {profile.currentHeavy.toLocaleString('tr-TR')}
              </span>
            </div>
          </div>
          <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[10px] border-t border-white/8">
            <span className={heavyEnough ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
              {heavyEnough ? 'Ağır Güç Hazır' : 'Ağır Stok Eksik'}
            </span>
            <span className="font-mono-num text-[#cbbca1]">
              {profile.netDailyHeavy >= 0 ? '+' : ''}
              {profile.netDailyHeavy}/gün
            </span>
          </div>
        </div>
      </div>

      {/* Plain-Turkish 1-line Coach */}
      <div className={`rounded-lg border px-2.5 py-2 flex items-start gap-2 text-[11px] leading-snug ${coachBorder}`}>
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-90" />
        <span>{coachMessage}</span>
      </div>

      {/* Doctrine Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-1.5 pt-0.5">
        <h4 className="text-xs font-display font-bold text-[#f3ead7] tracking-wide">
          Ordu Savaş Tarzı (Doktrin)
        </h4>
        <span
          data-testid="active-equipment-doctrine-label"
          className="text-[11px] font-semibold text-[#e8c67c]"
        >
          Seçili: {getDoctrineDisplayTitle(activeSpec, gameMode)}
        </span>
      </div>

      {/* Mobile-first visual doctrine cards (2-col grid, compact painted artwork banners) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {EQUIPMENT_DOCTRINES.map((spec) => {
          const isSelected = spec.id === activeDoctrineId;
          const displayTitle = getDoctrineDisplayTitle(spec, gameMode);
          const guide = DOCTRINE_PLAIN_GUIDE[spec.id];
          const artSrc = DOCTRINE_ARTWORK[spec.id];

          return (
            <button
              key={spec.id}
              type="button"
              data-testid={`equipment-doctrine-${spec.id}`}
              aria-pressed={isSelected}
              onClick={() => handleSelect(spec.id)}
              className={`group text-left overflow-hidden rounded-lg border transition-colors cursor-pointer min-h-[44px] ${
                isSelected
                  ? 'border-[#e5be73] bg-[#21180d] ring-1 ring-[#e5be73]/40'
                  : 'border-white/12 bg-[#120e09] hover:border-[#caa15a]/50'
              }`}
            >
              <div className="relative h-16 w-full overflow-hidden">
                <img
                  src={artSrc}
                  alt={displayTitle}
                  className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#120e09] via-[#120e09]/35 to-black/20" />
                <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1.5">
                  <span className="text-[11.5px] font-bold text-[#fbf3e1] drop-shadow-sm leading-tight">
                    {displayTitle}
                  </span>
                  {isSelected && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#f3d48c] shrink-0">
                      <Check className="w-3 h-3" />
                      <span>Aktif</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="px-2.5 py-2 space-y-1">
                <p className="text-[10.5px] text-[#e6dac3] leading-snug">
                  {guide.effectLine}
                </p>
                <p className="text-[10px] text-[#b8a98d] leading-snug">
                  <span className="text-[#e0b86e] font-semibold">Ne zaman seç:</span>{' '}
                  {guide.whenToPick}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
