import React, { useMemo } from 'react';
import type { GameModeId, Nation, Territory, UnitComposition } from '../../types/game';
import {
  evaluateTacticalBattleMatchup,
  getDoctrineDisplayTitle,
  getEquipmentDoctrineSpec,
} from '../../engine/tacticalCombatEngine';
import { DOCTRINE_ARTWORK, EQUIPMENT_ARTWORK } from '../drawers/military/equipmentArtwork';

interface TacticalMatchupBreakdownCardProps {
  attackerNation: Nation;
  defenderNation: Nation;
  attackerUnits?: UnitComposition;
  defenderUnits?: UnitComposition;
  attackerTroops: number;
  defenderTroops: number;
  territory: Territory;
  combatWidth: number;
  isRebelBattle: boolean;
  gameMode?: GameModeId;
}

function readinessText(pct: number): { label: string; colorClass: string } {
  if (pct < 25) return { label: `%${pct} (Kritik!)`, colorClass: 'text-rose-300' };
  if (pct < 60) return { label: `%${pct} (Eksik)`, colorClass: 'text-amber-300' };
  if (pct >= 100) return { label: `%${pct} (Tam Dolu)`, colorClass: 'text-emerald-300' };
  return { label: `%${pct} (Yeterli)`, colorClass: 'text-[#f1e4c9]' };
}

function combinedArmsText(branches: number): { label: string; colorClass: string } {
  if (branches >= 3) return { label: 'Tam Karma (Bonus)', colorClass: 'text-emerald-300' };
  if (branches === 2) return { label: '2 Sınıf (İyi)', colorClass: 'text-amber-200' };
  return { label: 'Tek Tip Ordu', colorClass: 'text-rose-300' };
}

export const TacticalMatchupBreakdownCard: React.FC<TacticalMatchupBreakdownCardProps> = ({
  attackerNation,
  defenderNation,
  attackerUnits,
  defenderUnits,
  attackerTroops,
  defenderTroops,
  territory,
  combatWidth,
  isRebelBattle,
  gameMode,
}) => {
  const matchup = useMemo(
    () =>
      evaluateTacticalBattleMatchup({
        attackerNation,
        defenderNation,
        attackerUnits,
        defenderUnits,
        attackerTroops,
        defenderTroops,
        territory,
        combatWidth,
        isRebelBattle,
      }),
    [
      attackerNation,
      defenderNation,
      attackerUnits,
      defenderUnits,
      attackerTroops,
      defenderTroops,
      territory,
      combatWidth,
      isRebelBattle,
    ]
  );

  const attDoctrineTitle = getDoctrineDisplayTitle(
    getEquipmentDoctrineSpec(matchup.attackerRatings.doctrineId),
    gameMode
  );
  const defDoctrineTitle = getDoctrineDisplayTitle(
    getEquipmentDoctrineSpec(matchup.defenderRatings.doctrineId),
    gameMode
  );

  const ratioDiff = matchup.attackerPowerMult - matchup.defenderPowerMult;
  const verdict =
    ratioDiff >= 0.08
      ? {
          headline: `${attackerNation.name} taktik olarak üstün`,
          sub: `Saldıran ordusu teçhizat ve sınıf avantajıyla yaklaşık +%${Math.round(
            ((matchup.attackerPowerMult / Math.max(0.5, matchup.defenderPowerMult)) - 1) * 100
          )} daha etkili vuruyor.`,
          accent: 'text-amber-200',
          art: DOCTRINE_ARTWORK[matchup.attackerRatings.doctrineId],
        }
      : ratioDiff <= -0.08
      ? {
          headline: `${defenderNation.name} taktik olarak üstün`,
          sub: `Savunan ordusu teçhizat, arazi veya karşı birlik avantajıyla yaklaşık +%${Math.round(
            ((matchup.defenderPowerMult / Math.max(0.5, matchup.attackerPowerMult)) - 1) * 100
          )} daha dirençli savaşıyor.`,
          accent: 'text-sky-200',
          art: DOCTRINE_ARTWORK[matchup.defenderRatings.doctrineId],
        }
      : {
          headline: 'Taktik güçler başa baş',
          sub: 'İki tarafın silah ve doktrin dengesi yakın — asker sayısı, arazi ve moral belirleyici olacak.',
          accent: 'text-[#e8d9bd]',
          art: EQUIPMENT_ARTWORK.balanced,
        };

  const activeFactors = matchup.factors.filter((f) => f.advantageSide !== 'EVEN');
  const displayFactors = activeFactors.length > 0 ? activeFactors : matchup.factors.slice(0, 2);

  const attEquip = readinessText(matchup.attackerRatings.equipmentReadinessPct);
  const defEquip = readinessText(matchup.defenderRatings.equipmentReadinessPct);
  const attArms = combinedArmsText(matchup.attackerRatings.combinedArmsBranches);
  const defArms = combinedArmsText(matchup.defenderRatings.combinedArmsBranches);

  return (
    <section
      data-testid="tactical-matchup-breakdown-card"
      className="overflow-hidden rounded-xl bg-[#100c08] border border-[#caa15a]/35"
    >
      {/* Visual Verdict Banner (3-second plain-Turkish takeaway) */}
      <div className="relative flex items-center gap-3 p-2.5 border-b border-[#caa15a]/20 bg-[#16110b]">
        <img
          src={verdict.art}
          alt={verdict.headline}
          className="w-16 h-12 rounded-md object-cover border border-[#caa15a]/30 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <h4 className={`text-xs font-display font-bold leading-tight ${verdict.accent}`}>
              {verdict.headline}
            </h4>
            <span className="text-[10px] font-mono-num text-[#b8a98d]">
              Cephe Limiti: {Math.round(combatWidth / 1000)}B asker
            </span>
          </div>
          <p className="text-[10.5px] text-[#cbbca1] leading-snug mt-0.5">
            {verdict.sub}
          </p>
        </div>
      </div>

      {/* Plain-Turkish 2-Side Comparison */}
      <div className="grid grid-cols-2 divide-x divide-white/10 border-b border-white/10 text-[10.5px]">
        <div className="p-2 space-y-1">
          <div className="font-bold text-amber-200 truncate">
            Saldıran · {attackerNation.name}
          </div>
          <div className="text-[10px] text-[#b8a98d] truncate">
            Doktrin: <span className="text-[#f0e5cf]">{attDoctrineTitle}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px]">
            <span>
              Silah: <strong className={`font-mono-num ${attEquip.colorClass}`}>{attEquip.label}</strong>
            </span>
            <span className="text-[#6f634f]">·</span>
            <span className={attArms.colorClass}>{attArms.label}</span>
          </div>
        </div>

        <div className="p-2 space-y-1">
          <div className="font-bold text-sky-200 truncate">
            Savunan · {defenderNation.name}
          </div>
          <div className="text-[10px] text-[#b8a98d] truncate">
            Doktrin: <span className="text-[#f0e5cf]">{defDoctrineTitle}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px]">
            <span>
              Silah: <strong className={`font-mono-num ${defEquip.colorClass}`}>{defEquip.label}</strong>
            </span>
            <span className="text-[#6f634f]">·</span>
            <span className={defArms.colorClass}>{defArms.label}</span>
          </div>
        </div>
      </div>

      {/* Plain-Turkish Reasons List */}
      <div className="p-2.5 space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#caa15a]">
          Savaşı Neler Belirliyor?
        </div>
        <div className="divide-y divide-white/8">
          {displayFactors.map((factor) => {
            const sideText =
              factor.advantageSide === 'ATTACKER'
                ? `Saldıran +%${factor.impactPct}`
                : factor.advantageSide === 'DEFENDER'
                ? `Savunan +%${factor.impactPct}`
                : 'Dengeli';
            const sideColor =
              factor.advantageSide === 'ATTACKER'
                ? 'text-amber-300'
                : factor.advantageSide === 'DEFENDER'
                ? 'text-sky-300'
                : 'text-[#b8a98d]';

            return (
              <div
                key={factor.id}
                data-testid={`tactical-factor-${factor.id}`}
                className="py-1 first:pt-0 last:pb-0 flex items-baseline justify-between gap-2 text-[10.5px]"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-[#f3ead7]">{factor.label}:</span>{' '}
                  <span className="text-[#bdb099]">{factor.detail}</span>
                </div>
                <span className={`shrink-0 font-mono-num font-bold text-[10px] ${sideColor}`}>
                  {sideText}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
