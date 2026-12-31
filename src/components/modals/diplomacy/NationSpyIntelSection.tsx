import React from 'react';
import { Eye, EyeOff, Flame, ShieldAlert, Swords, Coins, Compass, Users } from 'lucide-react';
import {
  buildTargetNationIntelDossier,
  SPY_DAILY_UPKEEP_GOLD,
  SPY_DEPLOY_DP_COST,
  SPY_DEPLOY_GOLD_COST,
} from '../../../engine/espionageIntelEngine';
import {
  INCITE_REBEL_AGITATION_GAIN,
  INCITE_REBEL_DP_COST,
  INCITE_REBEL_GOLD_COST,
  INCITE_REBEL_MIN_SPY_PROGRESS,
  INCITE_REBEL_PROGRESS_COST,
  evaluateInciteRebellionReadiness,
} from '../../../engine/espionageRebellionEngine';
import { getOrCreateRelation } from '../../../engine/core/diplomacyHelpers';
import { formatNumber, formatTroopsShort } from '../../../utils/formatters';
import { DiplomaticActionType } from '../../drawers/drawerTypes';
import { useGameStore } from '../../../store/useGameStore';
import { EnemyUnitTemplatesIntelCard } from './EnemyUnitTemplatesIntelCard';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
} from '../../../types/game';

interface NationSpyIntelSectionProps {
  playerNationId: string;
  targetNation: Nation;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  tick: number;
  onDiplomaticAction: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
}

export const NationSpyIntelSection: React.FC<NationSpyIntelSectionProps> = ({
  playerNationId,
  targetNation,
  nations,
  relations,
  wars,
  gameMode,
  tick,
  onDiplomaticAction,
}) => {
  const territories = useGameStore((s) => s.territories);
  const navalFleets = useGameStore((s) => s.navalFleets);
  const warJustifications = useGameStore((s) => s.warJustifications);
  const playerNation = nations[playerNationId];
  const spy = playerNation?.spyNetworks?.[targetNation.id];

  const dossier = React.useMemo(() => {
    if (!spy) return null;
    return buildTargetNationIntelDossier({
      spy,
      targetNation,
      playerNationId,
      nations,
      territories,
      relations,
      wars,
      navalFleets,
      warJustifications,
      gameMode,
      tick,
    });
  }, [
    spy,
    targetNation,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    navalFleets,
    warJustifications,
    gameMode,
    tick,
  ]);

  return (
    <div
      data-testid="nation-spy-intel-section"
      className="pt-2.5 border-t border-[#c89d54]/20 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Eye className="w-4 h-4 text-[#e0b86e] shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold text-[#f3ead7] tracking-wide">
              Casusluk &amp; İstihbarat Ağı
            </div>
            <div className="text-[9.5px] text-[#b4a489]">
              Hedef devletin ekonomisi, ordusu ve savaş niyetleri hakkında istihbarat toplar
            </div>
          </div>
        </div>

        {!spy ? (
          <button
            type="button"
            data-testid={`diplo-send-spy-${targetNation.id}`}
            onClick={() => onDiplomaticAction(targetNation.id, 'SEND_SPY')}
            title={`Casus Gönder (${SPY_DEPLOY_DP_COST} DP · ${SPY_DEPLOY_GOLD_COST} Altın · Günlük ${SPY_DAILY_UPKEEP_GOLD}A bakım)`}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#caa15a]/25 to-[#e0b86e]/20 hover:from-[#caa15a]/35 hover:to-[#e0b86e]/30 border border-[#e0b86e]/60 text-[11px] font-extrabold text-[#f3d182] flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Casus Gönder ({SPY_DEPLOY_GOLD_COST}A · {SPY_DEPLOY_DP_COST} DP)</span>
          </button>
        ) : (
          <button
            type="button"
            data-testid={`diplo-recall-spy-${targetNation.id}`}
            onClick={() => onDiplomaticAction(targetNation.id, 'RECALL_SPY')}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#231815] hover:bg-[#31201b] border border-rose-500/45 text-[10.5px] font-bold text-rose-200 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <EyeOff className="w-3 h-3" />
            <span>Casusu Geri Çek</span>
          </button>
        )}
      </div>

      {!spy && (
        <EnemyUnitTemplatesIntelCard
          entries={[]}
          spyTier={0}
          hasSpy={false}
          gameMode={gameMode}
        />
      )}

      {spy && dossier && (
        <div
          data-testid="spy-intel-dossier"
          className="rounded-xl bg-[#15110d] border border-[#c89d54]/30 p-2.5 space-y-2.5"
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="font-bold text-[#e0b86e]">{dossier.tierLabel}</span>
              <span className="font-mono-num text-[#f3ead7] font-bold">
                %{Math.round(dossier.progress)}
                <span className="text-[#9d8f76] font-normal">
                  {' '}
                  · {SPY_DAILY_UPKEEP_GOLD}A/gün
                </span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#0d0a07] border border-[#3a2f22] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-emerald-400 transition-all"
                style={{ width: `${Math.min(100, Math.round(dossier.progress))}%` }}
              />
            </div>
            {dossier.nextMilestoneLabel && (
              <div className="text-[9.5px] text-[#9d8f76]">
                Sonraki Kademe: <strong className="text-[#d9cbb3]">{dossier.nextMilestoneLabel}</strong>
              </div>
            )}
          </div>

          {!dossier.tier1 && (
            <div className="text-[10.5px] text-[#b4a489] italic">
              Ajanlarımız başkente yerleşiyor. %25 sızma seviyesine ulaşıldığında ekonomi ve ulusal odak raporları açılacak.
            </div>
          )}

          {dossier.tier1 && (
            <div className="rounded-lg bg-[#1c1610] border border-[#caa15a]/20 p-2 space-y-1.5">
              <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#e0b86e]">
                <Coins className="w-3 h-3" />
                <span>Ekonomi &amp; Yönetim Raporu</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                <div className="bg-[#130f0b] rounded px-2 py-1">
                  <div className="text-[9px] text-[#9d8f76]">Hazine / Günlük</div>
                  <div className="font-mono-num font-bold text-[#f3ead7]">
                    {formatNumber(dossier.tier1.treasury)}A{' '}
                    <span
                      className={
                        dossier.tier1.netDailyGold >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }
                    >
                      ({dossier.tier1.netDailyGold >= 0 ? '+' : ''}
                      {dossier.tier1.netDailyGold}A)
                    </span>
                  </div>
                </div>
                <div className="bg-[#130f0b] rounded px-2 py-1">
                  <div className="text-[9px] text-[#9d8f76]">İnsan Gücü</div>
                  <div className="font-mono-num font-bold text-[#f3ead7]">
                    {formatTroopsShort(dossier.tier1.manpower)}
                  </div>
                </div>
                <div className="bg-[#130f0b] rounded px-2 py-1">
                  <div className="text-[9px] text-[#9d8f76]">İstikrar · AE</div>
                  <div className="font-mono-num font-bold text-[#f3ead7]">
                    %{dossier.tier1.stability} · AE {dossier.tier1.aggressiveExpansion}
                  </div>
                </div>
                <div className="bg-[#130f0b] rounded px-2 py-1">
                  <div className="text-[9px] text-[#9d8f76]">Teknoloji</div>
                  <div className="font-mono-num font-bold text-sky-300">
                    {dossier.tier1.unlockedTechCount} Tekno
                  </div>
                </div>
              </div>
              {dossier.tier1.activeFocusTitle && (
                <div className="text-[10px] text-[#d9cbb3] flex items-center gap-1.5 pt-0.5">
                  <Compass className="w-3 h-3 text-[#e0b86e] shrink-0" />
                  <span>
                    Aktif Ulusal Odak: <strong className="text-[#f3ead7]">{dossier.tier1.activeFocusTitle}</strong>{' '}
                    (%{dossier.tier1.activeFocusProgressPct})
                  </span>
                </div>
              )}
            </div>
          )}

          <EnemyUnitTemplatesIntelCard
            entries={dossier.enemyUnitTemplates}
            spyTier={dossier.tier}
            hasSpy={true}
            gameMode={gameMode}
          />

          {dossier.tier2 && (
            <div className="rounded-lg bg-[#1c1610] border border-[#caa15a]/20 p-2 space-y-1.5">
              <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                <Swords className="w-3 h-3" />
                <span>Askerî Güç &amp; Garnizon İstihbaratı</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10.5px]">
                <div className="bg-[#130f0b] rounded px-2 py-1">
                  <div className="text-[9px] text-[#9d8f76]">Toplam Ordu</div>
                  <div className="font-mono-num font-bold text-[#f3ead7]">
                    {formatNumber(dossier.tier2.totalTroops)} Asker
                  </div>
                </div>
                <div className="bg-[#130f0b] rounded px-2 py-1">
                  <div className="text-[9px] text-[#9d8f76]">Donanma</div>
                  <div className="font-mono-num font-bold text-sky-200">
                    {dossier.tier2.totalWarships} Gemi ({dossier.tier2.fleetCount} Filo)
                  </div>
                </div>
                <div className="bg-[#130f0b] rounded px-2 py-1">
                  <div className="text-[9px] text-[#9d8f76]">Tahkimat</div>
                  <div className="font-mono-num font-bold text-[#f3ead7]">
                    {dossier.tier2.fortressLevels} Sv. Kale
                  </div>
                </div>
              </div>
              {dossier.tier2.topGarrisonProvinces.length > 0 && (
                <div className="text-[10px] text-[#d9cbb3] flex flex-wrap items-center gap-1.5">
                  <span className="text-[#9d8f76]">Ana Yığınak:</span>
                  {dossier.tier2.topGarrisonProvinces.map((p) => (
                    <span
                      key={p.id}
                      className="px-1.5 py-0.5 rounded bg-[#130f0b] border border-[#3a2f22] text-[9.5px] font-mono-num"
                    >
                      {p.name}: {formatTroopsShort(p.garrison)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {dossier.tier3 && (
            <div className="rounded-lg bg-[#1c1610] border border-emerald-500/25 p-2 space-y-1.5">
              <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                <ShieldAlert className="w-3 h-3" />
                <span>Tam Sızma: Diplomatik &amp; Savaş Niyetleri</span>
              </div>
              <div className="flex flex-wrap gap-2 text-[10px] text-[#e5d9c3]">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3 text-[#e0b86e]" />
                  Müttefik: <strong>{dossier.tier3.allyCount}</strong>
                </span>
                <span>
                  Aktif Savaş: <strong>{dossier.tier3.activeWarCount}</strong>
                </span>
                <span>
                  Savaş Yorgunluğu: <strong>%{dossier.tier3.warExhaustion}</strong>
                </span>
                <span>
                  Doktrin Sv.: <strong>Kara {dossier.tier3.modernizedArmyTier} / Deniz {dossier.tier3.modernizedNavalTier}</strong>
                </span>
              </div>
              {dossier.tier3.activeJustifications.length > 0 ? (
                <div className="space-y-1">
                  {dossier.tier3.activeJustifications.map((wj) => (
                    <div
                      key={wj.id}
                      className={`text-[10px] px-2 py-1 rounded border ${
                        wj.targetsPlayer
                          ? 'bg-rose-950/60 border-rose-500/50 text-rose-100 font-bold'
                          : 'bg-[#130f0b] border-[#3a2f22] text-[#d9cbb3]'
                      }`}
                    >
                      Savaş Sebebi Hazırlığı → {wj.targetName} (
                      {wj.status === 'READY'
                        ? 'Hazır — Her An Savaş Açabilir!'
                        : `${wj.daysRemaining} gün kaldı`}
                      )
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[10px] text-emerald-300/90">
                  Şu an gizli bir savaş sebebi hazırlığı tespit edilmedi.
                </div>
              )}
            </div>
          )}

          {/* Balanced Covert Operation: Incite Rebellion */}
          {playerNation && (() => {
            const pairRel = getOrCreateRelation(relations, playerNationId, targetNation.id);
            const readiness = evaluateInciteRebellionReadiness({
              actor: playerNation,
              target: targetNation,
              rel: pairRel,
              territories,
              tick,
            });
            const targetProv = readiness.target?.province;
            const isUprising = readiness.target?.mode === 'UPRISING';
            return (
              <div
                data-testid="spy-incite-rebellion-panel"
                className="rounded-lg bg-[#1d1411] border border-amber-500/30 p-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold text-amber-200">
                    <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Gizli Operasyon: İsyan Kışkırt</span>
                  </div>
                  <div className="text-[9.5px] text-[#cbbd9f] leading-snug">
                    {readiness.ready && targetProv ? (
                      <>
                        Hedef: <strong className="text-[#faf3e3]">{targetProv.name}</strong> (Huzursuzluk %{Math.round(targetProv.unrest || 0)}) ·{' '}
                        <span className={isUprising ? 'text-rose-300 font-bold' : 'text-amber-300 font-bold'}>
                          {isUprising ? 'Silahlı Ayaklanma' : `Huzursuzluk +${INCITE_REBEL_AGITATION_GAIN}`}
                        </span>{' '}
                        · -{INCITE_REBEL_PROGRESS_COST}% sızma
                      </>
                    ) : (
                      <span>{readiness.reason}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`diplo-incite-rebellion-${targetNation.id}`}
                  disabled={!readiness.ready}
                  onClick={() => onDiplomaticAction(targetNation.id, 'INCITE_REBELLION')}
                  title={`En az %${INCITE_REBEL_MIN_SPY_PROGRESS} sızma · ${INCITE_REBEL_GOLD_COST} Altın · ${INCITE_REBEL_DP_COST} DP · %35 ifşa riski · 180 gün bekleme`}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[10.5px] font-extrabold flex items-center gap-1.5 shrink-0 transition-colors ${
                    readiness.ready
                      ? 'bg-[#361c16] hover:bg-[#49241b] border-amber-400/60 text-amber-100 cursor-pointer'
                      : 'bg-[#17120e] border-[#3a2f22] text-[#7c705e] cursor-not-allowed opacity-70'
                  }`}
                >
                  <Flame className="w-3 h-3" />
                  <span>Kışkırt ({INCITE_REBEL_GOLD_COST}A · {INCITE_REBEL_DP_COST} DP)</span>
                </button>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
