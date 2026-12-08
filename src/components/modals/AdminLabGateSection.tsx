import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useAiDiplomacyStore } from '../../store/useAiDiplomacyStore';
import { sound } from '../../utils/soundEngine';

interface AdminLabStatusResponse {
  ok?: boolean;
  configured?: boolean;
  requiresFirstRunSetup?: boolean;
  unlocked?: boolean;
}

interface AdminLabAuthResponse {
  ok?: boolean;
  token?: string;
  message?: string;
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    const raw = await res.text();
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

interface AdminLabGateSectionProps {
  onLocked?: () => void;
}

export const AdminLabGateSection: React.FC<AdminLabGateSectionProps> = ({
  onLocked,
}) => {
  const adminLabToken = useAiDiplomacyStore((s) => s.adminLabToken);
  const adminLabUnlocked = useAiDiplomacyStore((s) => s.adminLabUnlocked);
  const tokenStats = useAiDiplomacyStore((s) => s.tokenStats);
  const setAdminLabSession = useAiDiplomacyStore((s) => s.setAdminLabSession);
  const lockAdminLab = useAiDiplomacyStore((s) => s.lockAdminLab);

  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [requiresFirstRunSetup, setRequiresFirstRunSetup] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchStatus = async () => {
      setIsLoadingStatus(true);
      setErrorMsg(null);
      try {
        const headers: Record<string, string> = {};
        if (adminLabToken) {
          headers.Authorization = `Bearer ${adminLabToken}`;
        }
        const res = await fetch('/api/admin-lab/status', { headers });
        const data = await parseJsonSafe<AdminLabStatusResponse>(res);
        if (cancelled) return;
        if (!res.ok || !data) {
          setErrorMsg('Sunucu durum kontrolüne ulaşılamadı.');
          return;
        }
        setRequiresFirstRunSetup(Boolean(data.requiresFirstRunSetup));
        if (adminLabUnlocked && data.unlocked === false) {
          void lockAdminLab();
        }
      } catch {
        if (!cancelled) {
          setErrorMsg('Sunucu durum kontrolüne ulaşılamadı.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingStatus(false);
        }
      }
    };
    void fetchStatus();
    return () => {
      cancelled = true;
    };
  }, [adminLabToken, adminLabUnlocked, lockAdminLab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setErrorMsg('Şifre en az 4 karakter olmalıdır.');
      return;
    }

    if (requiresFirstRunSetup && trimmed !== confirmPasscode.trim()) {
      setErrorMsg('Girilen şifreler birbiriyle eşleşmiyor.');
      return;
    }

    sound.playClick();
    setIsSubmitting(true);
    setErrorMsg(null);

    const endpoint = requiresFirstRunSetup
      ? '/api/admin-lab/claim'
      : '/api/admin-lab/unlock';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: trimmed }),
      });
      const data = await parseJsonSafe<AdminLabAuthResponse>(res);

      if (!res.ok || !data?.ok || !data.token) {
        setErrorMsg(data?.message || 'Doğrulama başarısız oldu.');
        setIsSubmitting(false);
        return;
      }

      setAdminLabSession(data.token);
      setRequiresFirstRunSetup(false);
      setPasscode('');
      setConfirmPasscode('');
      setIsSubmitting(false);
    } catch {
      setErrorMsg('Doğrulama isteği gönderilemedi.');
      setIsSubmitting(false);
    }
  };

  const handleLock = async () => {
    sound.playClick();
    await lockAdminLab();
    onLocked?.();
  };

  return (
    <section
      data-testid="admin-lab-gate-section"
      className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-b from-[#1e1710] to-[#14100c] border-2 border-[#e0b86e]/65 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          {adminLabUnlocked ? (
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <KeyRound className="w-4 h-4 text-[#e0b86e] shrink-0" />
          )}
          <h3 className="text-xs sm:text-sm font-display font-extrabold text-[#faf3e3] uppercase tracking-wide">
            Yönetici AI Test Modu
          </h3>
        </div>
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
            adminLabUnlocked
              ? 'bg-emerald-950/75 border-emerald-500/50 text-emerald-300'
              : 'bg-[#261d14] border-[#caa15a]/45 text-[#e0b86e]'
          }`}
        >
          {adminLabUnlocked ? 'OTURUM AÇIK' : 'KİLİTLİ'}
        </span>
      </div>

      {isLoadingStatus ? (
        <div className="flex items-center gap-2 text-xs text-[#c7b89e] py-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#e0b86e]" />
          <span>Yönetici oturum durumu denetleniyor...</span>
        </div>
      ) : adminLabUnlocked ? (
        <div className="space-y-3">
          <p className="text-xs text-[#e5d9c3] leading-relaxed">
            Yapay zeka lider sohbeti, Kırmızı Hat sesli görüşme, elçi mektupları, canlı emtia piyasası ve kararname masası yalnızca bu tarayıcı oturumu için açıldı. Normal oyuncular bu özellikleri görmez.
          </p>

          <div
            data-testid="admin-lab-token-telemetry"
            className="rounded-lg bg-[#110d09] border border-[#3a2e21] p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#e0bc78]">
              <span className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" />
                <span>Oturum Gemini Token Kullanımı</span>
              </span>
              <span className="font-mono-num text-[#c7b89e]">
                Model: {tokenStats?.lastModel ?? 'gemini-3.1-flash-lite'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-num">
              <div className="rounded bg-[#1a140e] px-2 py-1 border border-[#2f251b]">
                <div className="text-[10px] text-[#9e8f77]">Çağrı</div>
                <div className="font-bold text-[#faf3e3]">{tokenStats?.calls ?? 0}</div>
              </div>
              <div className="rounded bg-[#1a140e] px-2 py-1 border border-[#2f251b]">
                <div className="text-[10px] text-[#9e8f77]">Girdi</div>
                <div className="font-bold text-[#faf3e3]">
                  {(tokenStats?.promptTokens ?? 0).toLocaleString('tr-TR')}
                </div>
              </div>
              <div className="rounded bg-[#1a140e] px-2 py-1 border border-[#2f251b]">
                <div className="text-[10px] text-[#9e8f77]">Çıktı</div>
                <div className="font-bold text-[#faf3e3]">
                  {(tokenStats?.outputTokens ?? 0).toLocaleString('tr-TR')}
                </div>
              </div>
              <div className="rounded bg-[#1a140e] px-2 py-1 border border-[#2f251b]">
                <div className="text-[10px] text-[#9e8f77]">Toplam</div>
                <div className="font-bold text-emerald-300">
                  {(tokenStats?.totalTokens ?? 0).toLocaleString('tr-TR')}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-lab-lock-btn"
            onClick={() => void handleLock()}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-950/75 hover:bg-rose-900/80 border border-rose-500/55 text-rose-100 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Test Modunu Kilitle &amp; Normal Oyuna Dön</span>
          </button>
        </div>
      ) : (
        <form
          data-testid={
            requiresFirstRunSetup
              ? 'admin-lab-claim-form'
              : 'admin-lab-unlock-form'
          }
          onSubmit={handleSubmit}
          className="space-y-2.5"
        >
          <p className="text-[11.5px] text-[#d6c9b2] leading-relaxed">
            {requiresFirstRunSetup
              ? 'İlk kurulum: Bu sunucu için henüz yönetici şifresi tanımlanmamış. Test modunu açmak için en az 4 karakterli bir şifre belirleyin (kalıcı olması için Settings > Secrets içine ADMIN_LAB_PASSCODE ekleyebilirsiniz).'
              : 'Gizli yapay zeka test ortamını bu oturumda açmak için yönetici şifrenizi girin.'}
          </p>

          <div className="space-y-2">
            <input
              type="password"
              data-testid="admin-lab-passcode-input"
              value={passcode}
              disabled={isSubmitting}
              autoComplete={
                requiresFirstRunSetup ? 'new-password' : 'current-password'
              }
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={
                requiresFirstRunSetup
                  ? 'Yeni yönetici şifresi (en az 4 karakter)'
                  : 'Yönetici şifresi'
              }
              className="w-full min-h-[40px] rounded-xl bg-[#0f0c09] border border-[#caa15a]/50 focus:border-[#e0b86e] px-3 py-2 text-xs text-[#faf3e3] placeholder-[#8f826d] focus:outline-none"
            />

            {requiresFirstRunSetup && (
              <input
                type="password"
                data-testid="admin-lab-confirm-input"
                value={confirmPasscode}
                disabled={isSubmitting}
                autoComplete="new-password"
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="Yönetici şifresini tekrar girin"
                className="w-full min-h-[40px] rounded-xl bg-[#0f0c09] border border-[#caa15a]/50 focus:border-[#e0b86e] px-3 py-2 text-xs text-[#faf3e3] placeholder-[#8f826d] focus:outline-none"
              />
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="admin-lab-error-msg"
              className="rounded-lg bg-rose-950/70 border border-rose-500/50 px-3 py-2 flex items-center gap-2 text-xs text-rose-200"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            data-testid="admin-lab-submit-btn"
            disabled={isSubmitting || passcode.trim().length < 4}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#c89d54] hover:bg-[#d8af66] disabled:opacity-45 text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Doğrulanıyor...</span>
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  {requiresFirstRunSetup
                    ? 'Şifreyi Kaydet & Test Modunu Aç'
                    : 'AI Test Modunu Aç'}
                </span>
              </>
            )}
          </button>
        </form>
      )}
    </section>
  );
};
