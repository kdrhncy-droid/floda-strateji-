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
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0c0d0f] text-[#f3f4f6]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(ellipse at 78% 18%, rgba(216,185,122,0.14), transparent 50%), radial-gradient(ellipse at 12% 92%, rgba(255,255,255,0.06), transparent 46%)',
        }}
      />

      <header className="relative z-10 flex shrink-0 items-center gap-3 border-b border-white/10 bg-[#121316]/95 px-3 py-2.5 pt-[max(0.65rem,env(safe-area-inset-top,0px))] sm:px-6 sm:py-4">
        <button
          type="button"
          data-testid="mod-manager-back-btn"
          onClick={() => {
            sound.playClick();
            onBack();
          }}
          className="min-h-11 shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-bold text-[#e5e7eb] transition hover:bg-white/10 cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4" /> Ana menü
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#d8b97a]">
            <Puzzle className="h-3.5 w-3.5" /> Ek paketler
          </div>
          <h2 id="mod-manager-heading" className="truncate font-display text-lg font-bold text-white sm:text-2xl">
            Mod Kütüphanesi
          </h2>
        </div>
        <div className="hidden shrink-0 rounded-md border border-[#d8b97a]/35 bg-[#d8b97a]/12 px-3 py-1.5 text-[11px] font-semibold text-[#f3e5c2] sm:block">
          Etkin: {activeProfile.name}
        </div>
      </header>

      <main className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-6 sm:py-5">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:gap-5">
          <section className="rounded-xl border border-white/12 bg-[#141519]/95 p-3 shadow-xl sm:p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg border border-[#d8b97a]/30 bg-[#d8b97a]/10 p-2 text-[#d8b97a]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white sm:text-base">
                  Özgün oyun güvende, tam arayüz dönüşümü tek tıkla
                </h3>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#a8adb8] sm:text-sm">
                  FLODA Original her zaman varsayılan olarak korunur ve tek tıkla geri dönülebilir. Yerleşik Modern Taktik Arayüz modu; ana menüyü, senaryo ekranını, üst kaynak çubuğunu, komuta çekmecelerini, ayarları, minimap çerçevesini ve tüm resimli ikonları modern mat karbon-grafit vektör stile dönüştürür.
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
                  className={`flex min-h-40 flex-col rounded-xl border p-3 shadow-lg sm:p-4 ${
                    isActive
                      ? 'border-[#d4af64]/65 bg-[#161f2e]/95'
                      : 'border-white/10 bg-[#0f1622]/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className="mt-0.5 h-8 w-8 shrink-0 rounded-lg border border-white/20 shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${profile.palette.surface} 45%, ${profile.palette.accent} 100%)`,
                        }}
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
                              : profile.id === 'hoi4-hybrid-trial'
                              ? `Deneme Modu · HOI4 Harita & Taktik HUD · v${profile.version}`
                              : `Tam UI & HUD Modu · v${profile.version}`
                            : `Kullanıcı teması · v${profile.version}`}
                        </p>
                      </div>
                    </div>
                    {isActive && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#d4af64]/45 bg-[#d4af64]/15 px-2 py-1 text-[10px] font-bold text-[#f4e4bc]">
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
                      className={`min-h-10 flex-1 rounded-lg border px-3 text-xs font-bold transition cursor-pointer disabled:cursor-default ${
                        isActive
                          ? 'border-[#d8b97a]/45 bg-[#22242a] text-[#d8b97a] opacity-85'
                          : 'border-[#f0eadc] bg-[#f0eadc] text-[#0c0d0f] hover:bg-white'
                      }`}
                    >
                      {isActive ? 'Seçili profil' : 'Etkinleştir'}
                    </button>
                    {profile.source === 'user' && (
                      <button
                        type="button"
                        data-testid={`mod-remove-${profile.id}`}
                        aria-label={`${profile.name} temasını sil`}
                        onClick={() => handleRemove(profile.id)}
                        className="min-h-10 min-w-10 rounded-lg border border-rose-300/20 bg-rose-400/5 px-2.5 text-rose-200 transition hover:bg-rose-400/15 cursor-pointer"
                      >
                        <Trash2 className="mx-auto h-4 w-4" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>

          <section className="rounded-xl border border-white/10 bg-[#141519]/95 p-3 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Palette className="mt-0.5 h-4 w-4 shrink-0 text-[#d8b97a]" />
                <div>
                  <h3 className="text-sm font-bold text-white">Kendi tema paketini ekle</h3>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#989da8]">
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
                  className="min-h-10 rounded-lg border border-[#d8b97a]/40 bg-[#d8b97a]/12 px-3 text-xs font-bold text-[#f4e8c9] transition hover:bg-[#d8b97a]/22 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FileUp className="h-3.5 w-3.5" /> JSON mod ekle
                  </span>
                </button>
                <a
                  data-testid="mod-template-download"
                  href={`data:application/json;charset=utf-8,${encodeURIComponent(MOD_THEME_MANIFEST_TEMPLATE)}`}
                  download="floda-theme-mod-template.json"
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-[#e5e7eb] transition hover:bg-white/10"
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Şablonu indir
                </a>
              </div>
            </div>
            {statusMessage && (
              <p role="status" data-testid="mod-manager-status" className="mt-3 rounded-lg border border-[#d8b97a]/30 bg-[#1d1f24] px-3 py-2 text-xs text-[#f3e6c4]">
                {statusMessage}
              </p>
            )}
          </section>
        </div>
      </main>

      <footer className="relative z-10 shrink-0 border-t border-white/10 px-3 py-2 pb-[max(0.6rem,env(safe-area-inset-bottom,0px))] text-[10px] text-[#808692] sm:px-6 sm:py-3 sm:text-xs">
        Tema değişikliği anında uygulanır. Kullanıcı modunu silmek, yalnızca bu tarayıcıdaki tema kaydını kaldırır; FLODA Original etkilenmez.
      </footer>
    </div>
  );
};
