import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { CommandDrawersProps } from '../../drawers/drawerTypes';
import {
  IDEOLOGIES,
  computeNationTechMetrics,
  getReformsForMode,
  getTechTreeForMode,
} from '../../../data/world2026Data';
import { RELIGIONS, resolveTerritoryReligion } from '../../../data/religionAndCultureData';
import { ADVISOR_SLOTS, BATTLE_DOCTRINES } from '../../../engine/courtAdvisorsEngine';
import {
  findNationalFocusDef,
  getNationalFocusCatalogForNation,
} from '../../../engine/nationalFocusEngine';
import { cleanProvinceName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { ArmyModernizationCard } from '../../drawers/ArmyModernizationCard';
import { TechAdvantagesSection } from '../../drawers/government/TechAdvantagesSection';
import { Hoi4CouncilAdvisorsColumn } from './Hoi4CouncilAdvisorsColumn';
import {
  AttackSwordEmblem,
  FocusGearEmblem,
  LegacyStarEmblem,
  ScienceBeakerEmblem,
  StabilityScaleEmblem,
} from './Hoi4TacticalIcons';
import { BattleDoctrineId, IdeologyId, ReligionId } from '../../../types/game';

export const Hoi4GovernmentPolicyPanel: React.FC<CommandDrawersProps> = ({
  playerNation,
  playerEconomy,
  territories,
  onChangeIdeology,
  onEnactReform,
  onModernizeNationalArmy,
  onUpgradeTechAdvantage,
  onBatchAssimilate,
  onBatchStabilityFestival,
  onOpenLegacyModal,
  onOpenFullScreenTechTree,
  onOpenFocusTreeModal,
  onStartNationalFocus,
  onHireCourtAdvisor,
  onPromoteCourtAdvisor,
  onDismissCourtAdvisor,
  onSetBattleDoctrine,
  onChangeStateReligion,
  onStartMissionary,
  onClose,
  tick = 0,
  gameMode = 'EMPIRES_1440',
  playerWorldRank = 1,
}) => {
  const [showReligionPicker, setShowReligionPicker] = useState(false);

  const techMetrics = useMemo(
    () => computeNationTechMetrics(playerNation, territories, gameMode, playerEconomy.dailyResearch),
    [playerNation, territories, gameMode, playerEconomy.dailyResearch]
  );

  const activeTechTree = useMemo(() => getTechTreeForMode(gameMode), [gameMode]);
  const activeReforms = useMemo(() => getReformsForMode(gameMode), [gameMode]);
  const focusCatalog = useMemo(
    () => getNationalFocusCatalogForNation(playerNation.id, gameMode),
    [playerNation.id, gameMode]
  );
  const activeFocus = playerNation.activeNationalFocus;
  const activeFocusDef = activeFocus
    ? findNationalFocusDef(playerNation.id, activeFocus.focusId, gameMode)
    : undefined;
  const completedCount = playerNation.completedFocusIds?.length ?? 0;
  const focusPct =
    activeFocus && activeFocus.durationDays > 0
      ? Math.min(100, Math.round((activeFocus.progressDays / activeFocus.durationDays) * 100))
      : 0;

  const ideologyEntries = Object.values(IDEOLOGIES);
  const capitalTerr = territories[playerNation.capitalTerritoryId];
  const stateReligionId: ReligionId =
    playerNation.stateReligion ||
    (capitalTerr ? resolveTerritoryReligion(capitalTerr, playerNation) : 'ISLAM_SUNNI');
  const stateReligion = RELIGIONS[stateReligionId] || RELIGIONS.ISLAM_SUNNI;
  const nonStateRelProvs = useMemo(
    () =>
      Object.values(territories).filter(
        (t) =>
          t &&
          t.ownerId === playerNation.id &&
          !t.isOccupied &&
          !t.missionary &&
          resolveTerritoryReligion(t, playerNation) !== stateReligionId
      ),
    [territories, playerNation, stateReligionId]
  );

  const availLegacy = playerNation.legacyPoints ?? 0;
  const activeDoctrine: BattleDoctrineId = playerNation.battleTacticId || 'CAREFUL_ADVANCE';
  const filledAdvisors = ADVISOR_SLOTS.filter((s) => Boolean(playerNation.advisors?.[s])).length;
  const councilInfluencePct = Math.min(
    100,
    Math.round(
      40 +
        filledAdvisors * 10 +
        Math.min(20, (playerNation.enactedReforms?.length ?? 0) * 4) +
        Math.min(10, Math.round((playerNation.stability ?? 70) / 10))
    )
  );

  return (
    <div
      data-testid="hoi4-government-panel"
      className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs text-slate-100"
    >
      {/* Column 1: KONSEY ÜYELERİ */}
      <Hoi4CouncilAdvisorsColumn
        playerNation={playerNation}
        stateReligionId={stateReligionId}
        tick={tick}
        gameMode={gameMode}
        playerWorldRank={playerWorldRank}
        onHireCourtAdvisor={onHireCourtAdvisor}
        onPromoteCourtAdvisor={onPromoteCourtAdvisor}
        onDismissCourtAdvisor={onDismissCourtAdvisor}
      />

      {/* Column 2: KARARNAMELER, YASALAR & ORDU MODERNİZASYONU */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2.5 overflow-y-auto max-h-[540px]">
        <div className="font-extrabold uppercase tracking-wide text-amber-200 border-b border-slate-700/70 pb-1.5">
          Kararnameler &amp; Yasalar
        </div>
        <ArmyModernizationCard
          playerNation={playerNation}
          totalGarrison={playerEconomy.totalGarrison}
          gameMode={gameMode}
          onModernizeNationalArmy={onModernizeNationalArmy}
        />
        <div className="space-y-1.5">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300">
            Ulusal Reformlar &amp; Kanunlar
          </div>
          {activeReforms.map((ref) => {
            const enacted = playerNation.enactedReforms.includes(ref.id);
            const canAfford =
              !enacted &&
              playerNation.treasury >= ref.costGold &&
              playerNation.researchPoints >= ref.costResearch;
            return (
              <div
                key={ref.id}
                className="p-2 rounded bg-[#0d1219] border border-slate-700/75 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-100 truncate">{ref.name}</div>
                  <div className="text-[10px] text-emerald-300/90 truncate">{ref.effectLabel}</div>
                </div>
                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => {
                    sound.playDecree();
                    onEnactReform(ref.id);
                  }}
                  className={`px-2 py-1 rounded text-[10px] font-mono-num font-bold shrink-0 cursor-pointer border ${
                    enacted
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300 cursor-default'
                      : canAfford
                      ? 'bg-sky-700 hover:bg-sky-600 border-sky-400 text-white'
                      : 'bg-[#141a24] border-slate-700 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {enacted ? 'Yürürlükte' : `${ref.costGold}A · ${ref.costResearch}B`}
                </button>
              </div>
            );
          })}
        </div>
        {(onBatchAssimilate || onBatchStabilityFestival) && (
          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-700/70">
            {onBatchAssimilate && (
              <button
                type="button"
                onClick={() => {
                  sound.playTreaty();
                  onBatchAssimilate();
                }}
                className="min-h-[34px] px-2 rounded bg-emerald-900/75 hover:bg-emerald-800 border border-emerald-400/50 text-[10.5px] font-bold text-emerald-100 cursor-pointer"
              >
                Toplu Asimilasyon
              </button>
            )}
            {onBatchStabilityFestival && (
              <button
                type="button"
                onClick={() => {
                  sound.playDecree();
                  onBatchStabilityFestival();
                }}
                className="min-h-[34px] px-2 rounded bg-sky-900/75 hover:bg-sky-800 border border-sky-400/50 text-[10.5px] font-bold text-sky-100 cursor-pointer"
              >
                İstikrar Şenliği
              </button>
            )}
          </div>
        )}
      </section>

      {/* Column 3: KONSEY NÜFUZU, REJİM, DOKTRİN, ODAK & AVANTAJLAR */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2 overflow-y-auto max-h-[540px]">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5">
          <span className="font-extrabold uppercase tracking-wide text-sky-200">
            Konsey Nüfuzu &amp; Odak
          </span>
          <span className="font-mono-num text-emerald-300 font-bold">
            %{councilInfluencePct} Güç · +{(playerEconomy.effectiveMonthlyResearch ?? techMetrics.monthlyTechGrowth).toFixed(1)} Bilim
          </span>
        </div>

        <div className="p-2 rounded bg-[#0d1219] border border-slate-700/75 space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase text-slate-300">
            <span className="flex items-center gap-1.5">
              <FocusGearEmblem className="w-4 h-4" />
              <span>Aktif Ulusal Odak ({completedCount}/{focusCatalog.length})</span>
            </span>
            {activeFocusDef && <span className="font-mono-num text-sky-300">%{focusPct}</span>}
          </div>
          {activeFocusDef && activeFocus ? (
            <>
              <div className="font-bold text-slate-100 truncate">{activeFocusDef.title}</div>
              <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-700">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-amber-400"
                  style={{ width: `${Math.max(4, focusPct)}%` }}
                />
              </div>
            </>
          ) : !activeFocus && onStartNationalFocus && focusCatalog.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {focusCatalog
                .filter((f) => !(playerNation.completedFocusIds || []).includes(f.id))
                .slice(0, 2)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      sound.playResearch();
                      onStartNationalFocus(f.id);
                    }}
                    className="flex-1 min-w-[120px] px-2 py-1 rounded bg-[#151d29] hover:bg-sky-950/60 border border-slate-700 text-left text-[10px] flex justify-between gap-1 cursor-pointer"
                  >
                    <span className="font-bold text-slate-100 truncate">{f.title}</span>
                    <span className="font-mono-num text-amber-300 shrink-0">{f.durationDays}g</span>
                  </button>
                ))}
            </div>
          ) : null}
          {onOpenFocusTreeModal && (
            <button
              type="button"
              data-testid="gov-open-focus-tree-btn"
              onClick={() => {
                sound.playResearch();
                onOpenFocusTreeModal();
              }}
              className="w-full min-h-[32px] rounded bg-sky-700/85 hover:bg-sky-600 border border-sky-400/60 text-white font-extrabold cursor-pointer"
            >
              Ulusal Odak Ağacını Aç
            </button>
          )}
        </div>

        <div className="p-2 rounded bg-[#0d1219] border border-slate-700/75 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-300">
            <span className="inline-flex items-center gap-1">
              <AttackSwordEmblem className="w-3.5 h-3.5" />
              <span>Savaş Doktrini</span>
            </span>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setShowReligionPicker((p) => !p);
              }}
              className="text-sky-300 hover:underline font-bold cursor-pointer"
            >
              Din: {stateReligion.name}
            </button>
          </div>
          {showReligionPicker ? (
            <div className="space-y-1">
              {onStartMissionary && nonStateRelProvs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playTreaty();
                    onStartMissionary(nonStateRelProvs[0].id);
                  }}
                  className="w-full px-2 py-1 rounded bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/50 text-emerald-200 text-[10px] font-bold flex items-center justify-between cursor-pointer"
                >
                  <span>Tebliğ ({cleanProvinceName(nonStateRelProvs[0].name)})</span>
                  <Sparkles className="w-3 h-3" />
                </button>
              )}
              <div className="grid grid-cols-2 gap-1 max-h-24 overflow-y-auto">
                {Object.values(RELIGIONS).map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    disabled={rel.id === stateReligionId || !onChangeStateReligion}
                    onClick={() => {
                      sound.playDecree();
                      onChangeStateReligion?.(rel.id);
                      setShowReligionPicker(false);
                    }}
                    className={`px-1.5 py-1 rounded border text-[9.5px] font-bold truncate cursor-pointer ${
                      rel.id === stateReligionId
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                        : 'bg-[#141b25] border-slate-700 text-slate-300'
                    }`}
                  >
                    {rel.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {Object.values(BATTLE_DOCTRINES).map((doc) => {
                const active = activeDoctrine === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      sound.playWarDrum();
                      onSetBattleDoctrine?.(doc.id);
                    }}
                    title={doc.shortDesc}
                    className={`p-1.5 rounded border text-center cursor-pointer ${
                      active
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                        : 'bg-[#141b25] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-[9.5px] font-bold truncate">{doc.name}</div>
                    <div className="text-[8.5px] text-emerald-300 truncate">{doc.shortDesc}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-2 rounded bg-[#0d1219] border border-slate-700/75 space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-300 flex items-center gap-1.5">
            <StabilityScaleEmblem className="w-3.5 h-3.5" />
            <span>Rejim &amp; İdeoloji</span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {ideologyEntries.slice(0, 6).map((ideo) => {
              const active = playerNation.ideology === ideo.id;
              return (
                <button
                  key={ideo.id}
                  type="button"
                  disabled={active}
                  onClick={() => {
                    sound.playDecree();
                    onChangeIdeology(ideo.id as IdeologyId);
                  }}
                  className={`px-2 py-1 rounded border text-[10px] font-bold truncate cursor-pointer ${
                    active
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                      : 'bg-[#141b25] border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {ideo.name}
                </button>
              );
            })}
          </div>
        </div>

        <TechAdvantagesSection
          playerNation={playerNation}
          onUpgradeTechAdvantage={onUpgradeTechAdvantage}
        />

        <div className="grid grid-cols-3 gap-1.5 pt-1">
          {onOpenFullScreenTechTree && (
            <button
              type="button"
              data-testid="gov-open-tech-tree-btn"
              onClick={() => {
                sound.playResearch();
                onOpenFullScreenTechTree();
              }}
              className="min-h-[34px] px-1.5 rounded bg-[#18202c] hover:bg-slate-700 border border-sky-400/50 text-sky-100 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <ScienceBeakerEmblem className="w-3.5 h-3.5" />
              <span>
                Bilim ({playerNation.unlockedTechs.length}/
                {activeTechTree.filter((tech) => !tech.repeatable).length})
              </span>
            </button>
          )}
          {onOpenLegacyModal && (
            <button
              type="button"
              data-testid="gov-open-legacy-btn"
              onClick={() => {
                sound.playDecree();
                onOpenLegacyModal();
              }}
              className="min-h-[34px] px-1.5 rounded bg-[#18202c] hover:bg-slate-700 border border-amber-400/50 text-amber-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <LegacyStarEmblem className="w-3.5 h-3.5" />
              <span>Miras ({Math.round(availLegacy)})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[34px] px-1.5 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-100 font-bold text-[10px] cursor-pointer"
          >
            Haritaya Dön
          </button>
        </div>
      </section>
    </div>
  );
};
