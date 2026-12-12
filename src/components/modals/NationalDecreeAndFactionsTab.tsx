import React, { useState } from 'react';
import { Bot, Loader2, Scale, Send } from 'lucide-react';
import { useAiDiplomacyStore } from '../../store/useAiDiplomacyStore';
import { sound } from '../../utils/soundEngine';

const EXAMPLE_DECREES = [
  {
    label: 'Stratejik Sanayi & Rafineri Sübvansiyonu',
    text: 'Yerli ağır sanayi ve savunma sanayii fabrikalarına vergi muafiyeti tanınacak; finansmanı için lüks tüketim ve ithal mallara %15 ek gümrük vergisi konulacak.',
  },
  {
    label: 'Zorunlu Seferberlik & İhtiyat Çağrısı',
    text: 'Sınır güvenliği için yedek ihtiyat birlikleri silah altına çağrılacak ve ordu komutanlarına olağanüstü tedarik yetkisi verilecek.',
  },
  {
    label: 'Karşılıksız Para Basımı (Riskli / Zarar Edebilir)',
    text: 'Merkez Bankası hazine açığını kapatmak için karşılıksız yüklü miktarda para basacak ve tüm kamu harcamalarını bu parayla finanse edecek.',
  },
];

interface NationalDecreeAndFactionsTabProps {
  cleanPlayer: string;
}

export const NationalDecreeAndFactionsTab: React.FC<
  NationalDecreeAndFactionsTabProps
> = ({ cleanPlayer }) => {
  const [decreeInput, setDecreeInput] = useState('');
  const decreeHistory = useAiDiplomacyStore((s) => s.decreeHistory);
  const isEvaluatingDecree = useAiDiplomacyStore((s) => s.isEvaluatingDecree);
  const decreeError = useAiDiplomacyStore((s) => s.decreeError);
  const submitNationalDecree = useAiDiplomacyStore(
    (s) => s.submitNationalDecree
  );

  const handleDecreeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decreeInput.trim() || isEvaluatingDecree) return;
    sound.playClick();
    const sent = decreeInput;
    setDecreeInput('');
    await submitNationalDecree(sent);
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleDecreeSubmit}
        className="rounded-xl bg-[#120e0a] border-2 border-[#c89d54]/60 p-3.5 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#e0bc78]">
            <Bot className="w-4 h-4" />
            <span>
              {cleanPlayer} Serbest Ulusal Kararname Test Masası
            </span>
          </div>
          <span className="text-[10.5px] text-amber-300 font-semibold">
            Dikkat: Tek hamlede aşırı güç vermez; mantıksız kararlar zarar doğurur!
          </span>
        </div>

        <textarea
          rows={3}
          data-testid="national-decree-textarea"
          value={decreeInput}
          disabled={isEvaluatingDecree}
          onChange={(e) => setDecreeInput(e.target.value)}
          placeholder="Ülkeniz için istediğiniz iç veya dış kararnameyi serbestçe yazın..."
          className="w-full rounded-xl bg-[#1a140e] border border-[#4a3b2a] focus:border-[#e0bc78] p-2.5 text-xs text-[#faf3e3] placeholder-[#8f826d] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLE_DECREES.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => {
                  sound.playClick();
                  setDecreeInput(ex.text);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#1f1811] hover:bg-[#2c2217] border border-[#453726] text-[10.5px] font-bold text-[#e0bc78] cursor-pointer"
              >
                {ex.label}
              </button>
            ))}
          </div>

          <button
            type="submit"
            data-testid="submit-national-decree-btn"
            disabled={isEvaluatingDecree || !decreeInput.trim()}
            className="px-4 py-2 rounded-xl bg-[#c89d54] hover:bg-[#d8af66] disabled:opacity-45 text-[#14100c] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            {isEvaluatingDecree ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Kararname Değerlendiriliyor...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Kararnameyi Yürürlüğe Koy</span>
              </>
            )}
          </button>
        </div>

        {decreeError && (
          <div className="rounded-lg bg-rose-950/70 border border-rose-500/50 px-3 py-2 text-xs text-rose-200">
            {decreeError}
          </div>
        )}
      </form>

      <div className="space-y-2">
        <div className="text-xs font-extrabold text-[#e0bc78] flex items-center gap-1.5">
          <Scale className="w-4 h-4" />
          <span>Yürürlüğe Giren Kararnameler ve Toplumsal Sonuçları</span>
        </div>
        {decreeHistory.length === 0 ? (
          <p className="text-xs text-[#9b8e78]">
            Henüz özel bir ulusal kararname yayınlanmadı. Yukarıdaki masadan ilk kararnamenizi yazabilirsiniz.
          </p>
        ) : (
          <div className="space-y-2.5">
            {decreeHistory.map((rec) => (
              <div
                key={rec.id}
                className={`rounded-xl p-3 border text-xs space-y-1.5 ${
                  rec.isBackfireOrNetDamage
                    ? 'bg-rose-950/35 border-rose-500/50'
                    : 'bg-[#19140e] border-[#3d3123]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#faf3e3]">
                    {rec.title}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      rec.isBackfireOrNetDamage
                        ? 'bg-rose-900/80 text-rose-200'
                        : 'bg-emerald-950/80 text-emerald-300'
                    }`}
                  >
                    {rec.isBackfireOrNetDamage
                      ? 'GERİ TEPTİ / YAN ETKİ ZARARI'
                      : 'DENGELİ YÜRÜRLÜK'}
                  </span>
                </div>
                <p className="text-[11px] italic text-[#b9aa90]">
                  &ldquo;{rec.decreeText}&rdquo;
                </p>
                <p className="text-[#f3ead7]">{rec.publicReactionSummary}</p>
                <p className="text-[11px] text-[#c7b89e]">
                  <strong className="text-[#e0bc78]">Stratejik Analiz: </strong>
                  {rec.economicAndPoliticalAnalysis}
                </p>
                {rec.appliedEffectsSummary.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {rec.appliedEffectsSummary.map((ef) => (
                      <span
                        key={ef}
                        className="px-2 py-0.5 rounded bg-[#110d0a] border border-[#c89d54]/40 text-[10.5px] font-mono-num text-[#e0bc78]"
                      >
                        {ef}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
