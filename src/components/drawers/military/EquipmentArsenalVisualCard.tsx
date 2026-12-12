import React from 'react';
import { ArrowRight, Factory, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';
import type { GameModeId } from '../../../types/game';
import type {
  EquipmentLabels,
  NationIndustrialEquipmentProfile,
} from '../../../engine/industrialEquipmentEngine';
import { UnitEraArtworkThumb } from '../UnitEraArtworkThumb';

interface EquipmentArsenalVisualCardProps {
  profile: NationIndustrialEquipmentProfile;
  labels: EquipmentLabels;
  gameMode: GameModeId;
}

interface EraGearExamples {
  lightItems: string;
  heavyItems: string;
  lightPerRegiment: string;
  heavyPerRegiment: string;
}

function getEraGearExamples(gameMode: GameModeId): EraGearExamples {
  if (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  ) {
    return {
      lightItems: 'Tüfek, çelik miğfer, zırh, mızrak ve barut sandığı',
      heavyItems: 'Şahi kuşatma topu, dökme gülle ve ağır süvari zırhı',
      lightPerRegiment: '1.000 piyade ≈ 10 birim',
      heavyPerRegiment: '1.000 süvari/topçu ≈ 8–12 birim',
    };
  }
  if (gameMode === 'SICK_MAN_1876') {
    return {
      lightItems: 'Piyade tüfeği, süngü, palaska ve fişek cephanesi',
      heavyItems: 'Sahra topu, batarya kundakları ve ağır tahkimat silahı',
      lightPerRegiment: '1.000 piyade ≈ 10 birim',
      heavyPerRegiment: '1.000 topçu/süvari ≈ 8–12 birim',
    };
  }
  return {
    lightItems: 'Piyade tüfeği, balistik yelek, telsiz ve mühimmat',
    heavyItems: 'Zırhlı araç / tank, obüs topçu, SİHA ve hava savunma',
    lightPerRegiment: '1.000 piyade ≈ 10 birim',
    heavyPerRegiment: '1.000 zırhlı/topçu ≈ 8–12 birim',
  };
}

export const EquipmentArsenalVisualCard: React.FC<EquipmentArsenalVisualCardProps> = ({
  profile,
  labels,
  gameMode,
}) => {
  const examples = getEraGearExamples(gameMode);
  const combatPct = Math.round((profile.combatMultiplier - 1) * 100);
  const totalFactories = profile.factoryLevels + profile.industrialComplexLevels;
  const lightBarPct = Math.min(
    100,
    Math.round((profile.currentLight / Math.max(1, profile.targetLightReserve)) * 100)
  );
  const heavyBarPct = Math.min(
    100,
    Math.round((profile.currentHeavy / Math.max(1, profile.targetHeavyReserve)) * 100)
  );

  return (
    <section
      data-testid="equipment-arsenal-visual-card"
      className="rounded-2xl border border-[#caa15a]/40 bg-[#15110c] p-3 space-y-2.5 text-[#f3ead7]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#e0b86e] flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>Ne Üretiyorsun? · Cephane ve Silah Akışı</span>
          </div>
          <p className="text-[11px] text-[#cfc2ab] mt-0.5 leading-snug">
            Fabrikaların sadece sayı değil, birlik türlerine göre <strong className="text-[#faf3e3]">Hafif</strong> ve <strong className="text-[#faf3e3]">Ağır</strong> donanım üretir.
          </p>
        </div>
      </div>

      {/* Factory -> Frontline Visual Pipeline */}
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.45fr)] items-stretch gap-2">
        <div className="rounded-xl bg-[#1c1610] border border-[#caa15a]/30 p-2.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e0b86e]">
            <Factory className="w-3.5 h-3.5 shrink-0" />
            <span>Üretim Altyapın</span>
          </div>
          <div className="text-[11px] font-mono-num tabular-nums text-[#f3ead7] space-y-0.5">
            <div className="flex justify-between">
              <span className="text-[#cabca2]">Fabrika &amp; Sanayi</span>
              <strong>{totalFactories} Sv.</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#cabca2]">Tophâne / Döküm</span>
              <strong>{profile.artilleryFoundryLevels} Sv.</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#cabca2]">Askerî Pay</span>
              <strong className="text-amber-300">%{profile.militaryFactoryShare}</strong>
            </div>
          </div>
          <div className="text-[10.5px] text-[#b8a990] leading-snug pt-1 border-t border-[#caa15a]/20">
            Askerî payı yükseltmek günlük silah çıkışını hızlandırır; sivil inşaatı yavaşlatır.
          </div>
        </div>

        <div className="hidden sm:flex items-center justify-center text-[#caa15a]">
          <ArrowRight className="w-4 h-4" />
        </div>

        {/* Two Concrete Equipment Categories with Era Unit Artwork */}
        <div className="grid grid-cols-1 gap-1.5">
          <div className="rounded-xl bg-[#1b150f] border border-emerald-500/30 p-2 flex items-center gap-2.5">
            <UnitEraArtworkThumb
              unitType="infantry"
              gameMode={gameMode}
              tier={0}
              className="w-11 h-11 rounded-lg"
              alt={labels.lightLabel}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#faf3e3] truncate">
                  {labels.lightLabel}
                </span>
                <span className="text-[11px] font-mono-num font-bold text-emerald-300 shrink-0">
                  +{profile.dailyLightProduction}/gün
                </span>
              </div>
              <p className="text-[10.5px] text-[#d4c7b0] leading-snug">
                {examples.lightItems}
              </p>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-[#0d0a07] overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all"
                    style={{ width: `${lightBarPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-[#cabca2] shrink-0">
                  {examples.lightPerRegiment}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#1b150f] border border-amber-500/30 p-2 flex items-center gap-2.5">
            <UnitEraArtworkThumb
              unitType="armor"
              gameMode={gameMode}
              tier={0}
              className="w-11 h-11 rounded-lg"
              alt={labels.heavyLabel}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#faf3e3] truncate">
                  {labels.heavyLabel}
                </span>
                <span className="text-[11px] font-mono-num font-bold text-amber-300 shrink-0">
                  +{profile.dailyHeavyProduction}/gün
                </span>
              </div>
              <p className="text-[10.5px] text-[#d4c7b0] leading-snug">
                {examples.heavyItems}
              </p>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-[#0d0a07] overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${heavyBarPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-[#cabca2] shrink-0">
                  {examples.heavyPerRegiment}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Concrete Battlefield Effect Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
        <div
          className={`rounded-lg border px-2.5 py-1.5 flex items-center gap-2 ${
            combatPct >= 0
              ? 'bg-emerald-950/25 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-950/25 border-rose-500/35 text-rose-200'
          }`}
        >
          {combatPct >= 0 ? (
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>
            <strong>Muharebe Etkisi:</strong>{' '}
            {combatPct >= 0
              ? `Tam donanımlı ordu (+%${combatPct} güç)`
              : `Donanım açığı var (-%${Math.abs(combatPct)} güç kaybı)`}
          </span>
        </div>
        <div className="rounded-lg border border-[#caa15a]/25 bg-[#1b150f] px-2.5 py-1.5 text-[#d8cbb5]">
          <strong>Savaş &amp; Alım:</strong> Asker toplarken stoktan düşer; cephede her gün yıpranma kadar yenisi üretilmezse güç düşer.
        </div>
      </div>
    </section>
  );
};
