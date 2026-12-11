import React, { useMemo, useState } from 'react';
import {
  Coins,
  Compass,
  Crown,
  Eye,
  FlaskConical,
  Paintbrush,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  SandboxCustomResourceType,
  SandboxPaintMode,
} from '../../engine/sandboxEngine';
import { useGameStore } from '../../store/useGameStore';
import { cleanNationName } from '../../utils/formatters';

export const SandboxToolkitModal: React.FC = () => {
  const showSandboxModal = useGameStore((s) => s.showSandboxModal);
  const setShowSandboxModal = useGameStore((s) => s.setShowSandboxModal);
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const setSpectatorMode = useGameStore((s) => s.setSpectatorMode);
  const nations = useGameStore((s) => s.nations);
  const playerNationId = useGameStore((s) => s.playerNationId);
  const sandboxTargetNationId = useGameStore((s) => s.sandboxTargetNationId);
  const sandboxPaintMode = useGameStore((s) => s.sandboxPaintMode);
  const setSandboxTargetNationId = useGameStore((s) => s.setSandboxTargetNationId);
  const setSandboxPaintMode = useGameStore((s) => s.setSandboxPaintMode);
  const sandboxSwitchPlayerNation = useGameStore((s) => s.sandboxSwitchPlayerNation);
  const sandboxInjectResources = useGameStore((s) => s.sandboxInjectResources);
  const sandboxApplyCustomResource = useGameStore((s) => s.sandboxApplyCustomResource);
  const sandboxInstantCompleteQueues = useGameStore((s) => s.sandboxInstantCompleteQueues);
  const sandboxRevealAllWorld = useGameStore((s) => s.sandboxRevealAllWorld);
  const sandboxDiplomacyOverride = useGameStore((s) => s.sandboxDiplomacyOverride);

  const [customResourceType, setCustomResourceType] =
    useState<SandboxCustomResourceType>('GOLD');
  const [customAmountInput, setCustomAmountInput] = useState<string>('100000');

  const activeNations = useMemo(
    () =>
      Object.values(nations)
        .filter((n) => !n.isEliminated && n.id !== 'UNCLAIMED')
        .sort((a, b) =>
          cleanNationName(a.name).localeCompare(cleanNationName(b.name), 'tr')
        ),
    [nations]
  );

  const effectiveTargetId =
    sandboxTargetNationId && nations[sandboxTargetNationId]
      ? sandboxTargetNationId
      : playerNationId;

  const defaultSecondNationId = useMemo(() => {
    const other = activeNations.find((n) => n.id !== effectiveTargetId);
    return other?.id || effectiveTargetId;
  }, [activeNations, effectiveTargetId]);

  const [secondNationId, setSecondNationId] = useState<string>('');
  const resolvedSecondId =
    secondNationId && nations[secondNationId] && secondNationId !== effectiveTargetId
      ? secondNationId
      : defaultSecondNationId;

  if (!showSandboxModal) return null;

  const targetNation = nations[effectiveTargetId];
  const targetName = targetNation ? cleanNationName(targetNation.name) : effectiveTargetId;
  const parsedCustomAmount = Math.round(Number(customAmountInput) || 0);

  const paintOptions: Array<{
    mode: SandboxPaintMode;
    label: string;
    desc: string;
    testId: string;
  }> = [
    {
      mode: 'NONE',
      label: 'Fırça Kapalı',
      desc: 'Normal harita seçimi',
      testId: 'sandbox-brush-none',
    },
    {
      mode: 'TRANSFER_TO_TARGET',
      label: 'Toprak Devret / Boya',
      desc: `Tıklanan eyaleti ${targetName} devletine verir`,
      testId: 'sandbox-brush-transfer',
    },
    {
      mode: 'MAKE_UNCLAIMED',
      label: 'Sahipsiz Toprak Yap',
      desc: 'Tıklanan eyaleti kolonileştirilebilir sahipsiz toprağa çevirir',
      testId: 'sandbox-brush-unclaimed',
    },
    {
      mode: 'ADD_GARRISON',
      label: '+10.000 Asker Ekle',
      desc: 'Tıklanan eyaletteki garnizona +10.000 asker ekler',
      testId: 'sandbox-brush-garrison',
    },
  ];

  return (
    <div
      data-testid="sandbox-toolkit-modal"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
      onClick={() => setShowSandboxModal(false)}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#14100c] border border-[#caa15a]/65 shadow-2xl text-[#f3ead7] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#caa15a]/35 bg-gradient-to-r from-[#241b12] via-[#1c150e] to-[#241b12] sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
              <Wand2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold tracking-wide text-[#f8eedb] truncate">
                Sandbox &amp; Tanrı Modu Araç Kutusu
              </h2>
              <p className="text-[11px] text-[#b9a88d] truncate">
                İzleyici modu, sayı ile kaynak verme, harita boyama, ülke değiştirme ve diplomasi müdahalesi
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="sandbox-close-btn"
            onClick={() => setShowSandboxModal(false)}
            className="w-8 h-8 rounded-xl bg-[#1f1811] hover:bg-[#2c2218] border border-[#caa15a]/40 flex items-center justify-center text-[#e0b86e] cursor-pointer shrink-0"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* 0A. Spectator Mode (İzleyici Modu) */}
          <div className="rounded-xl bg-gradient-to-r from-[#111c26] via-[#152230] to-[#111c26] border border-sky-400/45 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-sky-200 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>İzleyici Modu (Ülke Bilgilerini Gör)</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                Tüm ülkeleri YZ yönetir, savaş sisi kalkar; haritada tıkladığınız ülkenin hazine, ordu ve teknoloji bilgilerini canlı izlersiniz.
              </p>
            </div>
            <button
              type="button"
              data-testid="sandbox-spectator-toggle"
              onClick={() => setSpectatorMode(!isSpectatorMode)}
              className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors shrink-0 ${
                isSpectatorMode
                  ? 'bg-sky-500/30 border-sky-300 text-sky-100'
                  : 'bg-[#1a2634] hover:bg-[#223244] border-sky-400/50 text-sky-200'
              }`}
            >
              {isSpectatorMode ? 'İzleyici Modu: AÇIK (Kapat)' : 'İzleyici Moduna Geç'}
            </button>
          </div>

          {/* 1. Target Nation Selector & Switch Player Nation */}
          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/35 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#e0b86e] flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                <span>Hedef Devlet Seçimi &amp; Yönetim / İzleme</span>
              </span>
              <span className="text-[11px] font-mono-num text-[#b8a78c]">
                {isSpectatorMode ? 'İzlenen Devlet' : 'Aktif Oyuncu'}:{' '}
                {cleanNationName(nations[playerNationId]?.name || playerNationId)}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                data-testid="sandbox-target-nation-select"
                value={effectiveTargetId}
                onChange={(e) => setSandboxTargetNationId(e.target.value)}
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#120e0a] border border-[#caa15a]/45 text-xs font-bold text-[#f3ead7]"
              >
                {activeNations.map((n) => (
                  <option key={n.id} value={n.id}>
                    {cleanNationName(n.name)} ({Math.round(n.treasury).toLocaleString('tr-TR')} Altın ·{' '}
                    {Math.round(n.manpower).toLocaleString('tr-TR')} İG)
                  </option>
                ))}
              </select>

              <button
                type="button"
                data-testid="sandbox-switch-nation-btn"
                disabled={effectiveTargetId === playerNationId}
                onClick={() => sandboxSwitchPlayerNation(effectiveTargetId)}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                  effectiveTargetId === playerNationId
                    ? 'bg-[#17120d] border-[#caa15a]/20 text-[#7d705c] cursor-default'
                    : 'bg-gradient-to-r from-amber-700 to-amber-600 hover:from-amber-600 hover:to-amber-500 border-amber-300/70 text-[#fff8eb] cursor-pointer shadow'
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                <span>
                  {effectiveTargetId === playerNationId
                    ? isSpectatorMode
                      ? 'Şu An İzlenen Devlet'
                      : 'Şu An Yönettiğiniz Devlet'
                    : isSpectatorMode
                    ? 'Bu Ülkeyi İzle'
                    : 'Bu Ülke Olarak Oyna'}
                </span>
              </button>
            </div>
          </div>

          {/* 1B. Direct Numeric Input for Gold, Manpower, Troops, Legacy & Tech Points */}
          <div
            data-testid="sandbox-custom-resource-section"
            className="rounded-xl bg-[#1b1510] border border-amber-400/45 p-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#f3d48c] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-amber-300" />
                <span>Sayı Yazarak Doğrudan Para / Kaynak / Asker Verme ({targetName})</span>
              </span>
              <span className="text-[11px] font-mono-num text-[#c5b497]">
                Hazine: {Math.round(targetNation?.treasury ?? 0).toLocaleString('tr-TR')} · İG:{' '}
                {Math.round(targetNation?.manpower ?? 0).toLocaleString('tr-TR')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                data-testid="sandbox-custom-resource-type"
                value={customResourceType}
                onChange={(e) =>
                  setCustomResourceType(e.target.value as SandboxCustomResourceType)
                }
                className="sm:col-span-5 min-h-[38px] px-3 rounded-xl bg-[#120e0a] border border-[#caa15a]/45 text-xs font-bold text-[#f3ead7]"
              >
                <option value="GOLD">Hazine / Altın (Para)</option>
                <option value="MANPOWER">İnsan Gücü (Yedek Asker)</option>
                <option value="GARRISON">Aktif Ordu / Garnizon Askeri</option>
                <option value="LEGACY">Medeniyet Miras Puanı</option>
                <option value="TECH_POINTS">Teknoloji &amp; Araştırma Puanı</option>
              </select>

              <input
                type="number"
                data-testid="sandbox-custom-amount-input"
                value={customAmountInput}
                onChange={(e) => setCustomAmountInput(e.target.value)}
                placeholder="Sayı girin (örn. 250000)"
                step="1000"
                className="sm:col-span-3 min-h-[38px] px-3 rounded-xl bg-[#120e0a] border border-amber-400/60 font-mono-num text-xs font-extrabold text-[#fff4dc] focus:outline-none focus:ring-1 focus:ring-amber-400"
              />

              <button
                type="button"
                data-testid="sandbox-custom-add-btn"
                onClick={() =>
                  sandboxApplyCustomResource({
                    targetNationId: effectiveTargetId,
                    resourceType: customResourceType,
                    mode: 'ADD',
                    amount: parsedCustomAmount,
                  })
                }
                className="sm:col-span-2 min-h-[38px] px-2.5 rounded-xl bg-emerald-800/80 hover:bg-emerald-700/85 border border-emerald-400/65 text-emerald-100 text-xs font-extrabold cursor-pointer"
              >
                Ekle (+)
              </button>

              <button
                type="button"
                data-testid="sandbox-custom-set-btn"
                onClick={() =>
                  sandboxApplyCustomResource({
                    targetNationId: effectiveTargetId,
                    resourceType: customResourceType,
                    mode: 'SET',
                    amount: parsedCustomAmount,
                  })
                }
                className="sm:col-span-2 min-h-[38px] px-2.5 rounded-xl bg-amber-800/80 hover:bg-amber-700/85 border border-amber-400/65 text-amber-100 text-xs font-extrabold cursor-pointer"
              >
                Sabitle (=)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] text-[#a7977e]">Hızlı Sayı Seç:</span>
              {[10000, 50000, 100000, 500000, 1000000, 5000000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setCustomAmountInput(String(val))}
                  className="px-2 py-0.5 rounded-md bg-[#120e0a] hover:bg-[#261d14] border border-[#caa15a]/35 font-mono-num text-[10px] font-bold text-[#e6c580] cursor-pointer"
                >
                  {val.toLocaleString('tr-TR')}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Live Map Paint Brush */}
          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/35 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#e0b86e] flex items-center gap-1.5">
                <Paintbrush className="w-3.5 h-3.5" />
                <span>Canlı Harita Fırçası (Eyalet Boyama)</span>
              </span>
              {sandboxPaintMode !== 'NONE' && (
                <button
                  type="button"
                  data-testid="sandbox-paint-on-map-btn"
                  onClick={() => setShowSandboxModal(false)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/25 border border-amber-400/70 text-amber-200 text-[11px] font-extrabold cursor-pointer hover:bg-amber-500/35"
                >
                  Pencereyi Gizle &amp; Haritada Boya
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {paintOptions.map((opt) => {
                const active = sandboxPaintMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    data-testid={opt.testId}
                    onClick={() => setSandboxPaintMode(opt.mode)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-[#fff6e3] shadow'
                        : 'bg-[#130f0b] hover:bg-[#1f1812] border-[#caa15a]/30 text-[#d7c8b0]'
                    }`}
                  >
                    <div className="text-xs font-extrabold flex items-center justify-between">
                      <span>{opt.label}</span>
                      {active && (
                        <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-200">
                          AKTİF
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#a7977e] mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Resource, Tech & World Exploration Cheats */}
          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/35 p-3 space-y-2.5">
            <span className="text-xs font-extrabold text-[#e0b86e] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Hızlı Kaynak, Teknoloji &amp; Keşif ({targetName})</span>
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="sandbox-add-gold-btn"
                onClick={() => sandboxInjectResources(effectiveTargetId, 'GOLD_50K')}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#251d13] hover:bg-[#33271a] border border-[#caa15a]/45 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Coins className="w-4 h-4 text-amber-300 shrink-0" />
                <span>+50.000 Altın Hazineye Ekle</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-add-manpower-btn"
                onClick={() => sandboxInjectResources(effectiveTargetId, 'MANPOWER_100K')}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#251d13] hover:bg-[#33271a] border border-[#caa15a]/45 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>+100.000 İnsangücü Ekle</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-unlock-techs-btn"
                onClick={() => sandboxInjectResources(effectiveTargetId, 'UNLOCK_ALL_TECHS')}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#251d13] hover:bg-[#33271a] border border-[#caa15a]/45 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <FlaskConical className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Tüm Teknolojileri Aç &amp; Modernize Et</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-max-stability-btn"
                onClick={() =>
                  sandboxInjectResources(effectiveTargetId, 'STABILITY_AND_CLEAR_AE')
                }
                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#251d13] hover:bg-[#33271a] border border-[#caa15a]/45 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-teal-300 shrink-0" />
                <span>%100 İstikrar &amp; 0 Koalisyon Agresifliği</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-instant-queues-btn"
                onClick={() => sandboxInstantCompleteQueues(effectiveTargetId)}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#251d13] hover:bg-[#33271a] border border-[#caa15a]/45 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span>İnşaat, Ordu &amp; Koloni Emirlerini Anında Bitir</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-reveal-world-btn"
                onClick={() => sandboxRevealAllWorld()}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#251d13] hover:bg-[#33271a] border border-[#caa15a]/45 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-amber-200 shrink-0" />
                <span>Tüm Haritayı Keşfet (Terra Incognita Aç)</span>
              </button>
            </div>
          </div>

          {/* 4. Diplomacy & War God Mode */}
          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/35 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#e0b86e] flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5" />
                <span>Diplomasi &amp; Savaş Tanrı Modu ({targetName} ↔ İkinci Devlet)</span>
              </span>
            </div>

            <select
              data-testid="sandbox-second-nation-select"
              value={resolvedSecondId}
              onChange={(e) => setSecondNationId(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#120e0a] border border-[#caa15a]/45 text-xs font-bold text-[#f3ead7]"
            >
              {activeNations
                .filter((n) => n.id !== effectiveTargetId)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    Karşı Devlet: {cleanNationName(n.name)}
                  </option>
                ))}
            </select>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="sandbox-force-war-btn"
                onClick={() =>
                  sandboxDiplomacyOverride(effectiveTargetId, resolvedSecondId, 'FORCE_WAR')
                }
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-950/80 hover:bg-rose-900/80 border border-rose-500/55 text-rose-100 text-xs font-bold cursor-pointer"
              >
                Anında Savaş Başlat
              </button>

              <button
                type="button"
                data-testid="sandbox-force-alliance-btn"
                onClick={() =>
                  sandboxDiplomacyOverride(effectiveTargetId, resolvedSecondId, 'FORCE_ALLIANCE')
                }
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-950/80 hover:bg-sky-900/80 border border-sky-500/55 text-sky-100 text-xs font-bold cursor-pointer"
              >
                Tam İttifak Kur (+100 İlişki)
              </button>

              <button
                type="button"
                data-testid="sandbox-force-vassal-btn"
                onClick={() =>
                  sandboxDiplomacyOverride(effectiveTargetId, resolvedSecondId, 'FORCE_VASSAL')
                }
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-950/80 hover:bg-amber-900/80 border border-amber-500/55 text-amber-100 text-xs font-bold cursor-pointer"
              >
                Karşı Devleti Vasal Yap
              </button>

              <button
                type="button"
                data-testid="sandbox-force-coalition-btn"
                onClick={() =>
                  sandboxDiplomacyOverride(
                    effectiveTargetId,
                    resolvedSecondId,
                    'TRIGGER_COALITION'
                  )
                }
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-purple-950/80 hover:bg-purple-900/80 border border-purple-400/55 text-purple-100 text-xs font-bold cursor-pointer"
              >
                Karşı Devlete Koalisyon Savaşı Tetikle
              </button>

              <button
                type="button"
                data-testid="sandbox-end-all-wars-btn"
                onClick={() =>
                  sandboxDiplomacyOverride(effectiveTargetId, resolvedSecondId, 'FORCE_PEACE_ALL')
                }
                className="sm:col-span-2 min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-950/80 hover:bg-emerald-900/80 border border-emerald-500/55 text-emerald-100 text-xs font-bold cursor-pointer"
              >
                Dünyadaki Tüm Savaşları Bitir (Küresel Barış)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
