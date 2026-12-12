import React, { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  FileUp,
  Palette,
  Puzzle,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  installUserModProfile,
  MAX_MANIFEST_BYTES,
  MOD_THEME_MANIFEST_TEMPLATE,
  removeUserModProfile,
  setActiveModProfile,
} from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import { sound } from '../../utils/soundEngine';

interface ModManagerViewProps {
  onBack: () => void;
}

export const ModManagerShortcut: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    data-testid="menu-mods-btn"
    onClick={onClick}
    className="aoh3-menu-btn w-full min-h-[40px] min-w-0 px-1 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 cursor-pointer"
  >
    <Puzzle className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
    <span className="text-[9px] sm:text-xs font-semibold leading-[10px]">Modlar</span>
  </button>
);

export const ModManagerView: React.FC<ModManagerViewProps> = ({ onBack }) => {
  const { profiles, activeProfile } = useModProfiles();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (file.size > MAX_MANIFEST_BYTES) {
      setStatusMessage('Dosya 32 KB sınırını aşıyor. Yalnızca küçük tema manifestleri kabul edilir.');
      return;
    }

    try {
      const manifest: unknown = JSON.parse(await file.text());
      const installed = installUserModProfile(manifest);
      setStatusMessage(`${installed.name} eklendi. İstersen şimdi etkinleştirebilirsin.`);
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : 'Mod dosyası okunamadı.'
      );
    }
  };

  const handleActivate = (id: string) => {
    sound.playClick();
    if (!setActiveModProfile(id)) {
      setStatusMessage('Bu profil artık yüklü değil.');
      return;
    }
    const profile = profiles.find((item) => item.id === id);
    setStatusMessage(`${profile?.name || 'Profil'} etkinleştirildi.`);
  };

  const handleRemove = (id: string) => {
    sound.playClick();
    if (removeUserModProfile(id)) {
      setStatusMessage('Kullanıcı teması kaldırıldı. Özgün FLODA profili korunur.');
    }
  };

  return (
    <div
      data-testid="mod-manager-view"
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0b1119] text-[#e8edf2]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(ellipse at 78% 18%, rgba(65,145,175,0.22), transparent 50%), radial-gradient(ellipse at 12% 92%, rgba(41,72,102,0.2), transparent 46%)',
        }}
      />

      <header className="relative z-10 flex shrink-0 items-center gap-3 border-b border-white/10 px-3 py-2.5 pt-[max(0.65rem,env(safe-area-inset-top,0px))] sm:px-6 sm:py-4">
        <button
          type="button"
          data-testid="mod-manager-back-btn"
          onClick={() => {
            sound.playClick();
            onBack();
          }}
          className="min-h-11 shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 transition hover:bg-white/10"
        >
          <span className="inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Ana menü
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-cyan-300">
            <Puzzle className="h-3.5 w-3.5" /> Ek paketler
          </div>
          <h2 id="mod-manager-heading" className="truncate font-display text-lg font-bold text-white sm:text-2xl">
            Mod Kütüphanesi
          </h2>
        </div>
        <div className="hidden shrink-0 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-100 sm:block">
          Etkin: {activeProfile.name}
        </div>
      </header>

      <main className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-6 sm:py-5">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:gap-5">
          <section className="rounded-xl border border-cyan-200/15 bg-slate-950/60 p-3 shadow-xl backdrop-blur sm:p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg border border-cyan-300/20 bg-cyan-300/10 p-2 text-cyan-200">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white sm:text-base">
                  Özgün oyun güvende, seçim sende
                </h3>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                  FLODA Original her zaman geri seçilebilir. Bu ilk mod altyapısı yalnızca izin verilen arayüz renklerini yükler; JSON içinden kod, betik veya oyun kuralı çalıştırılmaz. Böylece tema değiştirmek kayıtlarını ve senaryoları etkilemez.
                </p>
              </div>
            </div>
          </section>

          <section aria-label="Yüklü mod profilleri" className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {profiles.map((profile) => {
              const isActive = activeProfile.id === profile.id;
              return (
                <article
                  key={profile.id}
                  data-testid={`mod-profile-card-${profile.id}`}
                  data-active={isActive ? 'true' : 'false'}
                  className={`flex min-h-40 flex-col rounded-xl border p-3 shadow-lg backdrop-blur sm:p-4 ${
                    isActive
                      ? 'border-cyan-300/55 bg-cyan-950/35'
                      : 'border-white/10 bg-slate-950/55'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className="mt-0.5 h-8 w-8 shrink-0 rounded-lg border border-white/20 shadow-inner"
                        style={{ backgroundColor: profile.palette.accent }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-white sm:text-base">
                          {profile.name}
                        </h3>
                        <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          {profile.source === 'builtin'
                            ? profile.id === 'original'
                              ? 'Temel oyun · kaldırılamaz'
                              : 'FLODA paketi · arayüz'
                            : `Kullanıcı teması · v${profile.version}`}
                        </p>
                      </div>
                    </div>
                    {isActive && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-2 py-1 text-[10px] font-bold text-cyan-100">
                        <Check className="h-3 w-3" /> Etkin
                      </span>
                    )}
                  </div>

                  <p className="mt-3 flex-1 text-xs leading-relaxed text-slate-300">
                    {profile.description}
                  </p>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      data-testid={`mod-activate-${profile.id}`}
                      disabled={isActive}
                      onClick={() => handleActivate(profile.id)}
                      className="min-h-10 flex-1 rounded-lg border border-cyan-200/25 bg-cyan-300/10 px-3 text-xs font-bold text-cyan-50 transition hover:bg-cyan-300/20 disabled:cursor-default disabled:opacity-55"
                    >
                      {isActive ? 'Seçili profil' : 'Etkinleştir'}
                    </button>
                    {profile.source === 'user' && (
                      <button
                        type="button"
                        data-testid={`mod-remove-${profile.id}`}
                        aria-label={`${profile.name} temasını sil`}
                        onClick={() => handleRemove(profile.id)}
                        className="min-h-10 min-w-10 rounded-lg border border-rose-300/20 bg-rose-400/5 px-2.5 text-rose-200 transition hover:bg-rose-400/15"
                      >
                        <Trash2 className="mx-auto h-4 w-4" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>

          <section className="rounded-xl border border-white/10 bg-slate-950/55 p-3 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Palette className="mt-0.5 h-4 w-4 shrink-0 text-cyan-200" />
                <div>
                  <h3 className="text-sm font-bold text-white">Kendi tema paketini ekle</h3>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-400">
                    Şimdilik yalnızca güvenli renk temaları içe aktarılır. Senaryo, birlik veya ekonomi değiştiren mod dosyaları bu sürümde çalıştırılmaz.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                <input
                  ref={fileInputRef}
                  data-testid="mod-manifest-input"
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImport}
                />
                <button
                  type="button"
                  data-testid="mod-import-btn"
                  onClick={() => {
                    sound.playClick();
                    fileInputRef.current?.click();
                  }}
                  className="min-h-10 rounded-lg border border-cyan-200/25 bg-cyan-300/10 px-3 text-xs font-bold text-cyan-50 transition hover:bg-cyan-300/20"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileUp className="h-3.5 w-3.5" /> JSON mod ekle
                  </span>
                </button>
                <a
                  data-testid="mod-template-download"
                  href={`data:application/json;charset=utf-8,${encodeURIComponent(MOD_THEME_MANIFEST_TEMPLATE)}`}
                  download="floda-theme-mod-template.json"
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Şablonu indir
                </a>
              </div>
            </div>
            {statusMessage && (
              <p role="status" data-testid="mod-manager-status" className="mt-3 rounded-lg border border-cyan-200/15 bg-cyan-950/30 px-3 py-2 text-xs text-cyan-100">
                {statusMessage}
              </p>
            )}
          </section>
        </div>
      </main>

      <footer className="relative z-10 shrink-0 border-t border-white/10 px-3 py-2 pb-[max(0.6rem,env(safe-area-inset-bottom,0px))] text-[10px] text-slate-500 sm:px-6 sm:py-3 sm:text-xs">
        Tema değişikliği anında uygulanır. Kullanıcı modunu silmek, yalnızca bu tarayıcıdaki tema kaydını kaldırır; FLODA Original etkilenmez.
      </footer>
    </div>
  );
};
