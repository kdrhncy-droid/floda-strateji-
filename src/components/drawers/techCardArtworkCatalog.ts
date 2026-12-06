import { GameModeId, TechArtKey, TechBranch } from '../../types/game';
import { getTechArtwork, TechArtworkAsset } from './techArtwork';
import { TECH_ART_CATALOG, TechArtAssetId } from './techArt/techArtAssets';
import {
  resolveSemanticTechAssetId,
  resolveTechArtworkProfile,
  SemanticTechDescriptor,
  TechArtworkProfile,
} from './techArt/semanticTechArtwork';
import { MODE_TECH_ARTWORK_MAPS } from './techArt/techModeArtworkMaps';

export {
  TECH_ART_CATALOG,
  type TechArtAssetId,
  type TechArtEraBand,
} from './techArt/techArtAssets';
export {
  resolveTechArtworkProfile,
  resolveSemanticTechAssetId,
  type TechArtworkProfile,
} from './techArt/semanticTechArtwork';
export { MODE_TECH_ARTWORK_MAPS } from './techArt/techModeArtworkMaps';

export interface TechCardArtworkInput extends SemanticTechDescriptor {
  id: string;
  artKey?: TechArtKey;
  branch?: TechBranch;
}

/**
 * Backward-compatible default 1440 map (96 techs -> TechArtworkAsset).
 * New callers should always use `getTechCardArtwork(tech, gameMode)`.
 */
export const TECH_ID_ARTWORK_MAP: Record<string, TechArtworkAsset> =
  Object.fromEntries(
    Object.entries(MODE_TECH_ARTWORK_MAPS.HISTORICAL_1440).map(
      ([techId, assetId]) => [techId, TECH_ART_CATALOG[assetId].asset]
    )
  );

export function getTechCardAssetId(
  tech: TechCardArtworkInput,
  gameMode?: GameModeId | string
): TechArtAssetId {
  const profile: TechArtworkProfile = resolveTechArtworkProfile(gameMode);
  const modeMap = MODE_TECH_ARTWORK_MAPS[profile];
  const curated = modeMap[tech.id];
  if (curated) {
    return curated;
  }
  return resolveSemanticTechAssetId(tech, profile);
}

export function getTechCardArtwork(
  tech: TechCardArtworkInput,
  gameMode?: GameModeId | string
): TechArtworkAsset {
  const assetId = getTechCardAssetId(tech, gameMode);
  const entry = TECH_ART_CATALOG[assetId];
  if (entry) {
    return entry.asset;
  }
  return getTechArtwork(tech.artKey, tech.branch, gameMode);
}
