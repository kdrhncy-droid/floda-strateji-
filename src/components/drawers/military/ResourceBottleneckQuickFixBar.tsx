import React from 'react';
import { ArrowUpRight, Factory, Fuel, Landmark } from 'lucide-react';
import {
  findBestOilSupplierNation,
  resolveResourceQuickFixOptions,
} from '../../../engine/resourceBottleneckActions';
import type { StrategicResourceKey } from '../../../engine/strategicEquipmentEconomy';
import { useGameStore } from '../../../store/useGameStore';
import { sound } from '../../../utils/soundEngine';

export const OPEN_OIL_TRADE_SUPPLIER_EVENT = 'floda:open-oil-trade-supplier';

export interface ResourceBottleneckQuickFixBarProps {
  resourceKey: StrategicResourceKey | null | undefined;
  /** Optional target province ID to focus before opening Construction */
  targetTerritoryId?: string;
  compact?: boolean;
}

/**
 * Contextual 1-tap Turkish quick-fix buttons rendered inside recruitment
 * deficit/bottleneck alerts so players can immediately jump to building
 * the needed factory or purchasing oil from the best supplier.
 */
export const ResourceBottleneckQuickFixBar: React.FC<
  ResourceBottleneckQuickFixBarProps
> = ({ resourceKey, targetTerritoryId, compact = false }) => {
  const options = resolveResourceQuickFixOptions(resourceKey);
  if (options.length === 0) return null;

  const handleAction = (opt: (typeof options)[number]) => {
    sound.playClick();
    const s = useGameStore.getState();

    if (opt.kind === 'OPEN_CONSTRUCTION') {
      if (targetTerritoryId && s.territories[targetTerritoryId]) {
        useGameStore.setState({ selectedTerritoryId: targetTerritoryId });
      }
      s.setActiveTab('CONSTRUCTION');
      s.showToast(opt.hintTr);
      return;
    }

    if (opt.kind === 'OPEN_ECONOMY') {
      s.setActiveTab('ECONOMY');
      s.showToast(opt.hintTr);
      return;
    }

    if (opt.kind === 'OPEN_OIL_TRADE') {
      const supplier = findBestOilSupplierNation({
        playerNationId: s.playerNationId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
      });
      if (supplier && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(OPEN_OIL_TRADE_SUPPLIER_EVENT, {
            detail: { nationId: supplier.nationId },
          })
        );
        s.showToast(
          `Petrol ticareti için ${supplier.nationName} diplomasisi açıldı (${supplier.oilStockpile} stok · ${supplier.goldPerOil}A/birim).`
        );
        return;
      }
      s.setActiveTab('DIPLOMACY');
      s.showToast('Uygun petrol tedarikçisi için Diplomasi ekranı açıldı.');
    }
  };

  return (
    <div
      data-testid={`bottleneck-quickfix-bar-${resourceKey}`}
      className={`flex flex-wrap items-center gap-1.5 ${compact ? 'pt-1' : 'pt-1.5'}`}
    >
      {options.map((opt) => {
        const isOilTrade = opt.kind === 'OPEN_OIL_TRADE';
        const isEcon = opt.kind === 'OPEN_ECONOMY';
        const Icon = isOilTrade ? Fuel : isEcon ? Landmark : Factory;
        const testId = isOilTrade
          ? 'quickfix-buy-oil-btn'
          : isEcon
          ? 'quickfix-open-economy-btn'
          : `quickfix-build-${opt.building}-btn`;

        return (
          <button
            key={opt.label}
            type="button"
            data-testid={testId}
            onClick={(e) => {
              e.stopPropagation();
              handleAction(opt);
            }}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              isOilTrade
                ? 'bg-sky-950/80 hover:bg-sky-900/85 border-sky-400/60 text-sky-100'
                : 'bg-[#261c11] hover:bg-[#352616] border-[#e0b86e]/60 text-[#f5d896]'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span>{opt.label}</span>
            <ArrowUpRight className="w-3 h-3 opacity-80 shrink-0" />
          </button>
        );
      })}
    </div>
  );
};
