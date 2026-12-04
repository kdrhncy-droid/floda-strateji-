import { Crosshair } from 'lucide-react';
import type { NavalFleet, SeaArmy, Territory } from '../../types/game';

interface MapOrderHintsProps {
  territories: Record<string, Territory>;
  seaArmies: SeaArmy[];
  navalFleets: NavalFleet[];
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId: string | null;
  navalFleetOrderSourceId: string | null;
  selectedTerritoryId: string | null;
  selectedSeaArmyId: string | null;
  selectedNavalFleetId: string | null;
  onCancelArmyOrder: () => void;
}

/** Instructions for map-target selection, independent of canvas rendering. */
export function MapOrderHints({
  territories, seaArmies, navalFleets, armyOrderSourceId,
  seaArmyOrderSourceId, navalFleetOrderSourceId, selectedTerritoryId,
  selectedSeaArmyId, selectedNavalFleetId, onCancelArmyOrder,
}: MapOrderHintsProps) {
  return (
    <>
      {armyOrderSourceId && territories[armyOrderSourceId] && !selectedTerritoryId && (
        <div className="aoh3-hint absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-1.5rem)]">
          <Crosshair className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span className="text-xs font-medium truncate">
            <strong>{territories[armyOrderSourceId].name}</strong> ordusu için{' '}
            {territories[armyOrderSourceId].isCoastal
              ? 'hedef şehir veya açık deniz noktası seçin'
              : 'haritadan hedef şehir seçin'}
          </span>
          <button
            onClick={onCancelArmyOrder}
            className="px-2 py-0.5 text-[10.5px] font-bold bg-[#2a1512] hover:bg-[#3a1d18] text-[#f6e6c6] rounded-[2px] border border-[#caa15a]/45 whitespace-nowrap shrink-0"
          >
            İptal
          </button>
        </div>
      )}

      {seaArmyOrderSourceId &&
        !selectedSeaArmyId &&
        seaArmies.some((s) => s.id === seaArmyOrderSourceId) && (
          <div className="aoh3-hint absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-1.5rem)]">
            <Crosshair className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span className="text-xs font-medium truncate">
              <strong>
                {seaArmies.find((s) => s.id === seaArmyOrderSourceId)?.name ||
                  'Deniz Filosu'}
              </strong>{' '}
              için haritadan kıyı şehri veya yeni deniz noktası seçin
            </span>
            <button
              onClick={onCancelArmyOrder}
              className="px-2 py-0.5 text-[10.5px] font-bold bg-[#2a1512] hover:bg-[#3a1d18] text-[#f6e6c6] rounded-[2px] border border-[#caa15a]/45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              İptal
            </button>
          </div>
        )}

      {navalFleetOrderSourceId &&
        !selectedNavalFleetId &&
        navalFleets.some((f) => f.id === navalFleetOrderSourceId) && (
          <div className="aoh3-hint absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-1.5rem)]">
            <Crosshair className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="text-xs font-medium truncate">
              <strong>
                {navalFleets.find((f) => f.id === navalFleetOrderSourceId)?.name ||
                  'Savaş Donanması'}
              </strong>{' '}
              için açık denizde, boğazlarda, kendi limanınızda veya düşman kıyısında bir hedef nokta seçin
            </span>
            <button
              onClick={onCancelArmyOrder}
              className="px-2 py-0.5 text-[10.5px] font-bold bg-[#2a1512] hover:bg-[#3a1d18] text-[#f6e6c6] rounded-[2px] border border-[#caa15a]/45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              İptal
            </button>
          </div>
        )}

    </>
  );
}
