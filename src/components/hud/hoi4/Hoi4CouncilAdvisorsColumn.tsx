import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpCircle, RefreshCw, UserPlus, UserX } from 'lucide-react';
import { IDEOLOGIES } from '../../../data/world2026Data';
import {
  ADVISOR_SLOTS,
  computeAdvisorHireCost,
  computeAdvisorPromoteCost,
  formatAdvisorBonusLine,
  generateAdvisorCandidates,
  getAdvisorSlotTitle,
  getMaxAdvisorSkillForNation,
} from '../../../engine/courtAdvisorsEngine';
import { ensureNationRulerState } from '../../../engine/dynastyAndSuccessionEngine';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { getRulerPortraitAsset } from '../../common/rulerPortraitArtwork';
import { resolveAdvisorPortraitAsset } from '../../common/advisorPortraitArtwork';
import { cleanNationName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { AdvisorSlotId, CourtAdvisor, GameModeId, Nation, ReligionId } from '../../../types/game';

interface Hoi4CouncilAdvisorsColumnProps {
  playerNation: Nation;
  stateReligionId: ReligionId;
  tick: number;
  gameMode: GameModeId;
  playerWorldRank: number;
  onHireCourtAdvisor?: (advisor: CourtAdvisor) => void;
  onPromoteCourtAdvisor?: (slot: AdvisorSlotId) => void;
  onDismissCourtAdvisor?: (slot: AdvisorSlotId) => void;
}

export const Hoi4CouncilAdvisorsColumn: React.FC<Hoi4CouncilAdvisorsColumnProps> = ({
  playerNation,
  stateReligionId,
  tick,
  gameMode,
  playerWorldRank,
  onHireCourtAdvisor,
  onPromoteCourtAdvisor,
  onDismissCourtAdvisor,
}) => {
  const [pickingSlot, setPickingSlot] = useState<AdvisorSlotId | null>(null);
  const [candidateRefresh, setCandidateRefresh] = useState(0);

  const ideologyDef = IDEOLOGIES[playerNation.ideology];
  const hydratedNation = ensureNationRulerState(playerNation, gameMode, tick);
  const ruler = hydratedNation.ruler;

  const rulerPortrait = ruler
    ? getRulerPortraitAsset({
        nationId: hydratedNation.id,
        dynastyName: ruler.dynastyName,
        rulerName: ruler.name,
        rulerTitle: ruler.title,
        isElected: ruler.isElected,
        primaryCulture: hydratedNation.primaryCulture,
        stateReligion: stateReligionId,
        ideology: hydratedNation.ideology,
        gameMode,
      })
    : null;

  const hireCost = computeAdvisorHireCost(playerNation);
  const maxAdvisorSkill = getMaxAdvisorSkillForNation(playerNation);
  const availLegacy = playerNation.legacyPoints ?? 0;

  const candidates = useMemo(() => {
    if (!pickingSlot) return [];
    return generateAdvisorCandidates({
      nation: playerNation,
      slot: pickingSlot,
      tick,
      gameMode,
      refreshIndex: candidateRefresh,
    });
  }, [pickingSlot, playerNation, tick, gameMode, candidateRefresh]);

  const filledAdvisors = ADVISOR_SLOTS.filter((s) => Boolean(playerNation.advisors?.[s])).length;

  return (
    <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2 flex flex-col max-h-[540px] overflow-y-auto">
      <div className="flex items-center gap-2.5 border-b border-slate-700/70 pb-2">
        {rulerPortrait ? (
          <div className="w-13 h-15 rounded border border-sky-400/55 overflow-hidden bg-[#0a0f17] shrink-0 shadow">
            <img
              src={rulerPortrait.src}
              alt={ruler?.name || cleanNationName(playerNation.name)}
              className={`w-full h-full object-cover ${rulerPortrait.imageClassName || ''}`}
              style={{ objectPosition: rulerPortrait.objectPosition }}
            />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <NationFlagCanvasBadge
              nationId={playerNation.id}
              flagCode={playerNation.flagCode}
              color={playerNation.color}
              className="w-5 h-3.5 rounded border border-slate-500 shrink-0 block"
            />
            <div className="text-sm font-extrabold text-white truncate">
              {cleanNationName(playerNation.name)}
            </div>
          </div>
          <div className="text-[11px] text-amber-300 font-bold truncate mt-0.5">
            {ruler?.name || 'Devlet Konseyi'} · #{playerWorldRank}
          </div>
          <div className="text-[10px] text-sky-300 truncate">
            {ideologyDef?.name || playerNation.ideology} · İstikrar %{Math.round(playerNation.stability ?? 75)}
          </div>
        </div>
      </div>

      {pickingSlot ? (
        <div className="space-y-2 flex-1 flex flex-col">
          <div className="flex items-center justify-between gap-1.5 bg-[#0d1219] border border-slate-700/80 rounded p-2">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setPickingSlot(null);
              }}
              className="px-2 py-1 rounded bg-[#18202c] border border-slate-600 text-sky-200 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Geri</span>
            </button>
            <span className="font-bold text-[11px] text-amber-200 truncate">
              {getAdvisorSlotTitle(pickingSlot, gameMode)}
            </span>
            <button
              type="button"
              title="Yeni Adaylar Çağır"
              onClick={() => {
                sound.playClick();
                setCandidateRefresh((v) => v + 1);
              }}
              className="p-1.5 rounded bg-[#18202c] border border-slate-600 text-sky-300 hover:border-sky-400 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-[10px] font-mono-num text-slate-300 px-1 flex justify-between">
            <span>Atama Bedeli:</span>
            <span className="text-amber-300 font-bold">
              {hireCost.goldCost}A · {hireCost.legacyCost}M
            </span>
          </div>
          <div className="space-y-1.5">
            {candidates.map((cand) => {
              const b1 = formatAdvisorBonusLine(cand.bonuses[0], 1);
              const b2 = formatAdvisorBonusLine(cand.bonuses[1], 1);
              const candPortrait = resolveAdvisorPortraitAsset({
                advisorId: cand.id,
                slot: pickingSlot,
                portraitVariant: cand.portraitVariant,
                culture: playerNation.primaryCulture,
                religion: stateReligionId,
                gameMode,
                excludeSrc: rulerPortrait?.src,
              });
              const canAfford =
                playerNation.treasury >= hireCost.goldCost &&
                availLegacy >= hireCost.legacyCost;
              return (
                <div
                  key={cand.id}
                  className="p-2 rounded bg-[#0d1219] border border-slate-700/80 flex items-center gap-2"
                >
                  <img
                    src={candPortrait.src}
                    alt={cand.name}
                    className="w-10 h-11 rounded object-cover border border-slate-600 shrink-0"
                    style={{ objectPosition: candPortrait.objectPosition }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white truncate">{cand.name}</div>
                    <div className="text-[10px] text-emerald-300 truncate">
                      {b1.label}: {b1.valueText}
                    </div>
                    <div className="text-[10px] text-sky-300 truncate">
                      {b2.label}: {b2.valueText}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford || !onHireCourtAdvisor}
                    onClick={() => {
                      sound.playDecree();
                      onHireCourtAdvisor?.(cand);
                      setPickingSlot(null);
                    }}
                    className="px-2.5 py-1.5 rounded bg-sky-700 hover:bg-sky-600 disabled:opacity-40 border border-sky-400/60 text-white font-bold text-[10.5px] cursor-pointer shrink-0"
                  >
                    Ata
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-slate-300">
            <span>Konsey Üyeleri ({filledAdvisors}/4)</span>
            <span className="font-mono-num text-sky-300">Azami Sv.{maxAdvisorSkill}</span>
          </div>
          {ADVISOR_SLOTS.map((slot) => {
            const adv = playerNation.advisors?.[slot];
            const roleTitle = getAdvisorSlotTitle(slot, gameMode);
            const promoteCost = adv ? computeAdvisorPromoteCost(adv, playerNation) : null;
            const canPromote =
              Boolean(adv && promoteCost && adv.skillLevel < maxAdvisorSkill) &&
              playerNation.treasury >= (promoteCost?.goldCost ?? 0) &&
              availLegacy >= (promoteCost?.legacyCost ?? 0);
            const advPortrait = adv
              ? resolveAdvisorPortraitAsset({
                  advisorId: adv.id,
                  slot,
                  portraitVariant: adv.portraitVariant,
                  culture: playerNation.primaryCulture,
                  religion: stateReligionId,
                  gameMode,
                  excludeSrc: rulerPortrait?.src,
                })
              : null;
            const b1 = adv ? formatAdvisorBonusLine(adv.bonuses[0], adv.skillLevel) : null;
            const b2 = adv ? formatAdvisorBonusLine(adv.bonuses[1], adv.skillLevel) : null;

            return (
              <div
                key={slot}
                data-testid={`hoi4-council-slot-${slot.toLowerCase()}`}
                className="p-2 rounded bg-[#0d1219] border border-slate-700/75 flex items-center gap-2"
              >
                {advPortrait ? (
                  <img
                    src={advPortrait.src}
                    alt={adv?.name || roleTitle}
                    className="w-10 h-11 rounded object-cover border border-sky-400/50 shrink-0"
                    style={{ objectPosition: advPortrait.objectPosition }}
                  />
                ) : (
                  <div className="w-10 h-11 rounded border border-dashed border-slate-600 bg-[#141a24] flex items-center justify-center text-slate-500 shrink-0">
                    <UserPlus className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[9.5px] font-bold uppercase text-sky-300 truncate">
                    {roleTitle}
                  </div>
                  {adv && b1 && b2 ? (
                    <>
                      <div className="font-bold text-slate-100 truncate">
                        {adv.name}{' '}
                        <span className="font-mono-num text-amber-300 text-[10px]">
                          Sv.{adv.skillLevel}
                        </span>
                      </div>
                      <div className="text-[9.5px] font-mono-num text-emerald-300 truncate">
                        {b1.label} {b1.valueText} · {b2.label} {b2.valueText}
                      </div>
                    </>
                  ) : (
                    <div className="text-[10.5px] text-slate-400 truncate">
                      Boş koltuk — danışman atayın
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  {adv && adv.skillLevel < maxAdvisorSkill && onPromoteCourtAdvisor && (
                    <button
                      type="button"
                      disabled={!canPromote}
                      title={`Yükselt (${promoteCost?.goldCost}A · ${promoteCost?.legacyCost}M)`}
                      onClick={() => {
                        sound.playDecree();
                        onPromoteCourtAdvisor(slot);
                      }}
                      className="px-1.5 py-0.5 rounded bg-emerald-800/80 hover:bg-emerald-700 disabled:opacity-40 border border-emerald-400/50 text-[9.5px] font-bold text-emerald-100 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <ArrowUpCircle className="w-3 h-3" />
                      <span>Terfi</span>
                    </button>
                  )}
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setPickingSlot(slot);
                      }}
                      className="px-1.5 py-0.5 rounded bg-sky-800/80 hover:bg-sky-700 border border-sky-400/50 text-[9.5px] font-bold text-white cursor-pointer"
                    >
                      {adv ? 'Değiş' : 'Ata'}
                    </button>
                    {adv && onDismissCourtAdvisor && (
                      <button
                        type="button"
                        title="Azlet"
                        onClick={() => {
                          sound.playClick();
                          onDismissCourtAdvisor(slot);
                        }}
                        className="p-0.5 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 cursor-pointer"
                      >
                        <UserX className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
