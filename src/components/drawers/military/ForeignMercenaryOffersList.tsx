import React, { useMemo } from 'react';
import { Globe2, ShieldCheck } from 'lucide-react';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../../types/game';
import { buildForeignMercenaryOffers } from '../../../engine/mercenaryMarketEngine';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { cleanProvinceName } from '../../../utils/formatters';

export interface ForeignMercenaryOffersListProps {
  playerNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  tick: number;
  activeRecruitCity: Territory;
  requestedTroops: number;
  onHireForeignMercenary: (
    territoryId: string,
    sellerNationId: string,
    customTroops?: number
  ) => void;
}

export const ForeignMercenaryOffersList: React.FC<ForeignMercenaryOffersListProps> = ({
  playerNation,
  nations,
  territories,
  relations,
  wars,
  gameMode,
  tick,
  activeRecruitCity,
  requestedTroops,
  onHireForeignMercenary,
}) => {
  const offers = useMemo(() => {
    if (!nations || Object.keys(nations).length <= 1) return [];
    return buildForeignMercenaryOffers({
      buyerNation: playerNation,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      tick,
      requestedTroops,
      limit: 12,
    });
  }, [playerNation, nations, territories, relations, wars, gameMode, tick, requestedTroops]);

  if (offers.length === 0) return null;

  return (
    <div
      data-testid="foreign-mercenary-market"
      className="rounded-2xl bg-[#14100c] border border-[#caa15a]/40 p-2.5 space-y-2 shadow-lg"
    >
      <div className="space-y-0.5 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11.5px] font-extrabold text-[#e0b86e] inline-flex items-center gap-1.5 min-w-0">
            <Globe2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Devletlerden Paralı Asker Sözleşmeleri</span>
          </span>
          <span className="text-[9.5px] font-mono-num text-[#b8a990] shrink-0">
            {cleanProvinceName(activeRecruitCity.name)}
          </span>
        </div>
        <p className="text-[10px] text-[#cbb999] leading-snug inline-flex items-start gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Fiyat satıcı devletin askerî teknolojisine göre değişir · Satıcı asker veya insan gücü kaybetmeden altın komisyonu kazanır.
          </span>
        </p>
      </div>

      <div className="space-y-1.5 max-h-[270px] overflow-y-auto pr-0.5">
        {offers.map((offer) => {
          const disabled = activeRecruitCity.isOccupied || !offer.canHire;
          return (
            <div
              key={offer.sellerNationId}
              data-testid={`foreign-mercenary-card-${offer.sellerNationId}`}
              className="rounded-xl bg-[#19130e] border border-[#caa15a]/25 p-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <NationFlagCanvasBadge
                  nationId={offer.sellerNationId}
                  flagCode={offer.sellerFlagCode}
                  color={offer.sellerColor}
                  width={34}
                  height={22}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11.5px] font-bold text-[#faf3e3] truncate">
                      {offer.sellerName}
                    </span>
                    <span className="px-1.5 py-[1px] rounded bg-[#261d14] border border-[#caa15a]/35 font-mono-num text-[9px] text-[#f0cf88] shrink-0">
                      {offer.sellerTierLabel} · {offer.sellerTechCount} Tek
                    </span>
                  </div>
                  <div className="text-[9.5px] font-mono-num tabular-nums text-[#b8a990] truncate">
                    +{offer.troops.toLocaleString('tr-TR')} Asker · {offer.musterDays}g · İlişki{' '}
                    <span
                      className={
                        offer.relationScore >= 15
                          ? 'text-emerald-300'
                          : offer.relationScore < 0
                          ? 'text-rose-300'
                          : 'text-[#e0b86e]'
                      }
                    >
                      {Math.round(offer.relationScore)}
                    </span>{' '}
                    · Satıcıya +{offer.sellerRevenue.toLocaleString('tr-TR')}A
                  </div>
                  {offer.blockReason && (
                    <div className="text-[9.5px] text-rose-300 truncate mt-0.5">
                      {offer.blockReason}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={disabled}
                data-testid={`hire-foreign-mercenary-${offer.sellerNationId}`}
                onClick={() =>
                  onHireForeignMercenary(
                    activeRecruitCity.id,
                    offer.sellerNationId,
                    offer.troops
                  )
                }
                className={`min-h-[34px] px-2.5 rounded-xl text-[10.5px] font-extrabold font-mono-num tabular-nums shrink-0 whitespace-nowrap cursor-pointer ${
                  !disabled
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow'
                    : 'bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/20 cursor-not-allowed'
                }`}
              >
                Kirala · {offer.goldCost.toLocaleString('tr-TR')}A
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
