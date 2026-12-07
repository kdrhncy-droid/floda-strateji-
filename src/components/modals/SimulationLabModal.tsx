import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, BarChart3, Play, Square, X } from 'lucide-react';
import { GAME_MODES } from '../../data/world2026Data';
import { formatGameDate } from '../../engine/core/combatAndNavalCalc';
import type { GameModeId } from '../../types/game';

type CountryResult = {
  id: string;
  name: string;
  eliminated: boolean;
  provinces: number;
  provinceDelta: number;
  treasury: number;
  treasuryDelta: number;
  manpower: number;
  stability: number;
  inflation: number;
  researchPoints: number;
  techAdvantagePoints: number;
  legacyPoints: number;
  loans: number;
  population: number;
  dailyIncome: number;
  netDailyGold: number;
  garrison: number;
  economyInvestment: number;
  economyTier: number;
  researchTier: number;
  militaryTier: number;
  unlockedTechs: number;
  buildings: number;
  buildingDelta: number;
  queuedConstructions: number;
  resources: Record<string, number>;
};

type SimulationResult = {
  mode: GameModeId;
  startYear: number;
  endTick: number;
  targetDays: number;
  stopped: boolean;
  seed: number;
  countries: CountryResult[];
  activeWars: number;
  newsEvents: Array<{ id: string; tick: number; dateStr: string; title: string; description: string; type: string }>;
  eliminatedCountries: Array<{ name: string; tick: number }>;
};

interface SimulationLabModalProps {
  isOpen: boolean;
  initialMode: GameModeId;
  onClose: () => void;
}

const number = (value: number) => Math.round(value).toLocaleString('tr-TR');
const csvCell = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

export const SimulationLabModal: React.FC<SimulationLabModalProps> = ({
  isOpen,
  initialMode,
  onClose,
}) => {
  const workerRef = useRef<Worker | null>(null);
  const [mode, setMode] = useState<GameModeId>(initialMode);
  const [years, setYears] = useState(30);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000_000));
  const [status, setStatus] = useState<'READY' | 'RUNNING' | 'DONE' | 'ERROR'>('READY');
  const [progress, setProgress] = useState({ days: 0, targetDays: 0 });
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'COUNTRIES' | 'EVENTS'>('COUNTRIES');
  const [sortBy, setSortBy] = useState<keyof CountryResult>('techAdvantagePoints');
  const [sortDesc, setSortDesc] = useState(true);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [isOpen]);

  const sortedCountries = useMemo(() => {
    if (!result) return [];
    return [...result.countries].sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      const compare = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv), 'tr');
      return (sortDesc ? -1 : 1) * compare;
    });
  }, [result, sortBy, sortDesc]);

  if (!isOpen) return null;

  const start = () => {
    workerRef.current?.terminate();
    setResult(null);
    setError('');
    setProgress({ days: 0, targetDays: years * 365 });
    setStatus('RUNNING');
    const worker = new Worker(new URL('../../workers/simulationLab.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === 'PROGRESS') {
        setProgress({ days: message.days, targetDays: message.targetDays });
      } else if (message.type === 'DONE') {
        setResult(message.result as SimulationResult);
        setProgress((current) => ({ ...current, days: message.result.endTick }));
        setStatus('DONE');
        worker.terminate();
        workerRef.current = null;
      } else if (message.type === 'ERROR') {
        setError(message.message || 'Simülasyon sırasında bilinmeyen bir hata oluştu.');
        setStatus('ERROR');
        worker.terminate();
        workerRef.current = null;
      }
    };
    worker.onerror = () => {
      setError('Simülasyon işçisi başlatılamadı. Sayfayı yenileyip yeniden deneyin.');
      setStatus('ERROR');
      worker.terminate();
      workerRef.current = null;
    };
    worker.postMessage({ type: 'START', mode, years, seed });
  };

  const stop = () => workerRef.current?.postMessage({ type: 'STOP' });

  const exportResults = (kind: 'csv' | 'json') => {
    if (!result) return;
    let content: string;
    let mime: string;
    let filename: string;
    if (kind === 'json') {
      content = JSON.stringify(result, null, 2);
      mime = 'application/json;charset=utf-8';
      filename = `floda-sim-${result.mode}-${result.endTick}gun.json`;
    } else {
      const headers = [
        'Ülke', 'Elendi', 'Eyalet', 'Eyalet Farkı', 'Hazine', 'Hazine Farkı', 'İnsan Gücü',
        'İstikrar', 'Enflasyon', 'Araştırma', 'Avantaj Puanı', 'Miras Puanı', 'Borç',
        'Nüfus (bin)', 'Günlük Brüt Gelir', 'Günlük Net Altın', 'Garnizon', 'Eyalet Ekonomi Yatırımı',
        'Ekonomi Yatırım Kademesi', 'Araştırma Yatırım Kademesi', 'Askerî Akademi Kademesi', 'Açılan Teknoloji',
        'Bina Seviyesi', 'Bina Net Farkı', 'İnşaat Kuyruğu', 'Kaynak Eyaletleri (JSON)',
      ];
      content = [headers.map(csvCell).join(','), ...result.countries.map((country) => [
        country.name, country.eliminated ? 'Evet' : 'Hayır', country.provinces, country.provinceDelta,
        country.treasury, country.treasuryDelta, country.manpower, country.stability, country.inflation,
        country.researchPoints, country.techAdvantagePoints, country.legacyPoints, country.loans,
        country.population, country.dailyIncome, country.netDailyGold, country.garrison, country.economyInvestment,
        country.economyTier, country.researchTier, country.militaryTier, country.unlockedTechs,
        country.buildings, country.buildingDelta, country.queuedConstructions, JSON.stringify(country.resources),
      ].map(csvCell).join(','))].join('\n');
      mime = 'text/csv;charset=utf-8';
      filename = `floda-sim-${result.mode}-${result.endTick}gun.csv`;
    }
    const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const chooseSort = (key: keyof CountryResult) => {
    if (key === sortBy) setSortDesc((value) => !value);
    else { setSortBy(key); setSortDesc(true); }
  };
  const column = (label: string, key: keyof CountryResult) => (
    <th className="p-2 text-right whitespace-nowrap">
      <button type="button" onClick={() => chooseSort(key)} className="hover:text-[#f2d18e] cursor-pointer">
        {label}{sortBy === key ? (sortDesc ? ' ↓' : ' ↑') : ''}
      </button>
    </th>
  );

  const progressPct = progress.targetDays ? Math.min(100, progress.days / progress.targetDays * 100) : 0;
  const modeName = GAME_MODES.find((entry) => entry.id === (result?.mode || mode))?.name || mode;
  const timelineEntries = result
    ? [
        ...result.newsEvents,
        ...result.eliminatedCountries.map((event) => ({
          id: `elimination-${event.name}-${event.tick}`,
          tick: event.tick,
          dateStr: formatGameDate(event.tick, result.mode),
          title: 'Ülke elendi',
          description: event.name,
          type: 'ELIMINATION',
        })),
      ].sort((a, b) => a.tick - b.tick)
    : [];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-2 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="simulation-lab-title">
      <section className="w-full max-w-7xl max-h-[94dvh] flex flex-col overflow-hidden rounded-2xl border border-[#9d7843]/70 bg-[#110f0d] text-[#f0e6d2] shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-[#6d5435]/60 p-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-6 w-6 text-[#e0bc78]" />
            <div>
              <h2 id="simulation-lab-title" className="font-display text-lg sm:text-xl font-bold">Simülasyon Laboratuvarı</h2>
              <p className="text-xs text-[#a99a80]">Ülkelerin ekonomi, yatırım ve inşaat performansını kaydet</p>
            </div>
          </div>
          <button type="button" aria-label="Simülasyon laboratuvarını kapat" onClick={onClose} className="rounded-lg p-2 text-[#c9bda9] hover:bg-white/10 cursor-pointer"><X className="h-5 w-5" /></button>
        </header>

        <div className="flex flex-wrap items-end gap-3 border-b border-[#3a3228] bg-[#191510] p-3 sm:px-6">
          <label className="grid min-w-[210px] flex-1 gap-1 text-xs text-[#c9bda9]">Senaryo
            <select value={mode} disabled={status === 'RUNNING'} onChange={(event) => setMode(event.target.value as GameModeId)} className="h-10 rounded-lg border border-[#57452f] bg-[#100e0c] px-3 text-sm text-[#f0e6d2]">
              {GAME_MODES.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label className="grid w-28 gap-1 text-xs text-[#c9bda9]">Süre (yıl)
            <input type="number" min={1} max={30} step={1} value={years} disabled={status === 'RUNNING'} onChange={(event) => setYears(Math.max(1, Math.min(30, Number(event.target.value) || 1)))} className="h-10 rounded-lg border border-[#57452f] bg-[#100e0c] px-3 text-sm text-[#f0e6d2]" />
          </label>
          <label className="grid w-40 gap-1 text-xs text-[#c9bda9]">Tohum
            <input type="number" value={seed} disabled={status === 'RUNNING'} onChange={(event) => setSeed(Number(event.target.value) || 0)} className="h-10 rounded-lg border border-[#57452f] bg-[#100e0c] px-3 text-sm text-[#f0e6d2]" />
          </label>
          {status === 'RUNNING' ? (
            <button type="button" onClick={stop} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#8c342d] px-4 text-sm font-bold hover:bg-[#a64037] cursor-pointer"><Square className="h-4 w-4" /> Durdur ve sonuçları al</button>
          ) : (
            <button type="button" onClick={start} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#c89d54] px-4 text-sm font-bold text-[#110f0d] hover:bg-[#ddb66e] cursor-pointer"><Play className="h-4 w-4 fill-current" /> {result ? 'Yeni koşu başlat' : 'Simülasyonu başlat'}</button>
          )}
        </div>

        {status === 'RUNNING' && (
          <div className="space-y-2 px-4 pt-3 sm:px-6" role="status" aria-live="polite">
            <div className="flex justify-between gap-3 text-xs text-[#d7c8ad]"><span>Çalışıyor · {number(progress.days)} / {number(progress.targetDays)} oyun günü</span><span>{progressPct.toFixed(1)}%</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-[#30271c]"><div className="h-full rounded-full bg-[#d1a65e] transition-[width]" style={{ width: `${progressPct}%` }} /></div>
            <p className="text-[11px] text-[#998d79]">Simülasyon arka planda çalışıyor; durdurma isteği gün sonu adımında uygulanır.</p>
          </div>
        )}
        {error && <div role="alert" className="m-4 rounded-lg border border-red-700/60 bg-red-950/30 p-3 text-sm text-red-200">{error}</div>}

        {result ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 sm:px-6">
              <div className="text-sm text-[#e6d7bd]">{modeName} · {formatGameDate(result.endTick, result.mode)} · {result.stopped ? 'Durduruldu' : 'Tamamlandı'} · Tohum {result.seed}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => exportResults('csv')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#76603e] px-3 text-xs hover:bg-white/5 cursor-pointer"><ArrowDownToLine className="h-4 w-4" /> CSV indir</button>
                <button type="button" onClick={() => exportResults('json')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#76603e] px-3 text-xs hover:bg-white/5 cursor-pointer"><ArrowDownToLine className="h-4 w-4" /> JSON indir</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 px-4 py-3 sm:px-6">
              <span className="rounded-lg bg-[#211b13] px-3 py-2 text-xs">Aktif savaş: <b>{result.activeWars}</b></span>
              <span className="rounded-lg bg-[#211b13] px-3 py-2 text-xs">Eliminasyon: <b>{result.eliminatedCountries.length}</b></span>
              <span className="rounded-lg bg-[#211b13] px-3 py-2 text-xs">Kaydedilen olay: <b>{timelineEntries.length}</b></span>
              <span className="rounded-lg bg-[#211b13] px-3 py-2 text-xs">Ülke: <b>{result.countries.length}</b></span>
            </div>
            <div className="flex gap-2 px-4 sm:px-6">
              <button type="button" onClick={() => setTab('COUNTRIES')} className={`rounded-t-lg px-4 py-2 text-xs font-bold ${tab === 'COUNTRIES' ? 'bg-[#30271c] text-[#f1d49c]' : 'text-[#aaa08e]'}`}>Ülke sonuçları</button>
              <button type="button" onClick={() => setTab('EVENTS')} className={`rounded-t-lg px-4 py-2 text-xs font-bold ${tab === 'EVENTS' ? 'bg-[#30271c] text-[#f1d49c]' : 'text-[#aaa08e]'}`}>Olay günlüğü ({timelineEntries.length})</button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto border-t border-[#57452f] bg-[#17130f]">
              {tab === 'COUNTRIES' ? (
                <table className="w-full min-w-[1750px] border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-[#282117] text-[#dfc89f]"><tr className="text-right"><th className="sticky left-0 bg-[#282117] p-2 text-left">Ülke</th>{column('Eyalet', 'provinces')}{column('Δ Eyalet', 'provinceDelta')}{column('Hazine', 'treasury')}{column('Δ Hazine', 'treasuryDelta')}{column('İnsan gücü', 'manpower')}{column('İstikrar', 'stability')}{column('Enflasyon', 'inflation')}{column('Araştırma', 'researchPoints')}{column('Avantaj puanı', 'techAdvantagePoints')}{column('Miras', 'legacyPoints')}{column('Borç', 'loans')}{column('Nüfus (bin)', 'population')}{column('Günlük gelir', 'dailyIncome')}{column('Net altın/gün', 'netDailyGold')}{column('Garnizon', 'garrison')}{column('Eyalet yatırımı', 'economyInvestment')}{column('Ekonomi kademesi', 'economyTier')}{column('Araştırma kademesi', 'researchTier')}{column('Askerî kademe', 'militaryTier')}{column('Teknoloji', 'unlockedTechs')}{column('Bina seviyesi', 'buildings')}{column('Δ Bina', 'buildingDelta')}{column('İnşaat kuyruğu', 'queuedConstructions')}<th className="p-2 text-left">Kaynak bölgeleri</th></tr></thead>
                  <tbody>{sortedCountries.map((country) => <tr key={country.id} className={`border-b border-[#3a3228]/70 hover:bg-white/[0.03] ${country.eliminated ? 'opacity-50' : ''}`}><th className="sticky left-0 bg-[#17130f] p-2 text-left font-semibold">{country.name}{country.eliminated && <span className="ml-1 text-[10px] text-red-300">ELENDİ</span>}</th><td className="p-2 text-right">{number(country.provinces)}</td><td className={`p-2 text-right ${country.provinceDelta > 0 ? 'text-emerald-300' : country.provinceDelta < 0 ? 'text-red-300' : ''}`}>{country.provinceDelta > 0 ? '+' : ''}{number(country.provinceDelta)}</td><td className="p-2 text-right">{number(country.treasury)}</td><td className="p-2 text-right">{country.treasuryDelta > 0 ? '+' : ''}{number(country.treasuryDelta)}</td><td className="p-2 text-right">{number(country.manpower)}</td><td className="p-2 text-right">{number(country.stability)}</td><td className="p-2 text-right">{number(country.inflation)}%</td><td className="p-2 text-right">{number(country.researchPoints)}</td><td className="p-2 text-right font-bold text-[#edc36f]">{number(country.techAdvantagePoints)}</td><td className="p-2 text-right">{number(country.legacyPoints)}</td><td className="p-2 text-right">{number(country.loans)}</td><td className="p-2 text-right">{number(country.population)}</td><td className="p-2 text-right">{number(country.dailyIncome)}</td><td className={`p-2 text-right ${country.netDailyGold < 0 ? 'text-red-300' : 'text-emerald-300'}`}>{number(country.netDailyGold)}</td><td className="p-2 text-right">{number(country.garrison)}</td><td className="p-2 text-right">{number(country.economyInvestment)}</td><td className="p-2 text-right">{number(country.economyTier)}</td><td className="p-2 text-right">{number(country.researchTier)}</td><td className="p-2 text-right">{number(country.militaryTier)}</td><td className="p-2 text-right">{number(country.unlockedTechs)}</td><td className="p-2 text-right">{number(country.buildings)}</td><td className="p-2 text-right">{country.buildingDelta > 0 ? '+' : ''}{number(country.buildingDelta)}</td><td className="p-2 text-right">{number(country.queuedConstructions)}</td><td className="p-2 text-left">{Object.entries(country.resources).map(([resource, count]) => `${resource}: ${count}`).join(' · ') || '—'}</td></tr>)}</tbody>
                </table>
              ) : (
                <div className="divide-y divide-[#3a3228]/70">
                  {timelineEntries.length ? timelineEntries.slice().reverse().map((event) => <article key={event.id} className="grid gap-1 p-3 sm:grid-cols-[150px_100px_1fr]"><time className="text-xs text-[#d8b26e]">{event.dateStr}</time><span className="text-[10px] uppercase tracking-wide text-[#9c8e77]">{event.type}</span><div><h3 className="text-sm font-semibold">{event.title}</h3><p className="text-xs text-[#b6a992]">{event.description}</p></div></article>) : <p className="p-6 text-sm text-[#a99a80]">Bu koşuda kaydedilmiş olay bulunamadı.</p>}
                </div>
              )}
            </div>
          </>
        ) : status !== 'RUNNING' ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-8">
            <div className="mx-auto max-w-2xl rounded-xl border border-[#54432d] bg-[#191510]/95 p-5 sm:p-7">
              <h3 className="font-display text-lg font-bold text-[#e9cb91]">AI ülkelerini karşılaştırmalı gözlemle</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#c7baa2]">Koşu mevcut oyun simülasyon motorunu kullanır. Ülkeler için insan oyuncu tanımlanmaz. Sonuçlar ülke kaynaklarını, avantaj puanlarını, yatırım/inşaat seviyelerini ve haber günlüğündeki olayları içerir. Durdurma gün sonunda uygulanır.</p>
              <div className="mt-4 rounded-lg border border-[#6b5536]/70 bg-[#211b13] p-3 text-xs leading-relaxed text-[#b4a68d]">Bu ilk sürüm günlük headless adımla ilerler; gerçek zamanlı görsel savaşlar çizilmez. 30 yıllık dünya koşuları cihaza göre uzun sürebilir. Bina sütunu anlık bina seviyesini ve başlangıca göre net farkı verir; olay bazlı tamamlanma/yıkım defteri sonraki aşamada eklenecek. Kaynak sütunu ülkenin sahip olduğu kaynak bölgelerini sayar. Aynı tohumu yeniden kullanarak koşuları karşılaştırabilirsin.</div>
              <div className="mt-4 flex items-center gap-2 text-xs text-[#9e927d]"><span className="h-2 w-2 rounded-full bg-[#d1a65e]" />Seçili: {modeName} · hedef {years} yıl</div>
            </div>
          </div>
        ) : null}
        <footer className="flex justify-end border-t border-[#3a3228] p-3 sm:px-6"><button type="button" onClick={onClose} className="min-h-10 rounded-lg border border-[#57452f] px-4 text-sm text-[#d9cbb1] hover:bg-white/5 cursor-pointer">Kapat</button></footer>
      </section>
    </div>
  );
};
