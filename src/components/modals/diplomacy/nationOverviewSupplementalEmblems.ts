import { getNationalFocusCatalogForNation } from '../../../engine/nationalFocusEngine';
import type { AoH3StatEmblemItem } from '../../common/AoH3StatEmblemStrip';
import type { GameModeId, Nation } from '../../../types/game';
import { formatTroopsShort } from '../../../utils/formatters';

export function getNationOverviewSupplementalEmblems(
  nation: Nation,
  gameMode: GameModeId
): AoH3StatEmblemItem[] {
  const warExhaustion = Math.round(nation.warExhaustion || 0);
  const unspentTechPoints = Math.max(
    0,
    Math.floor(nation.techAdvantagePoints ?? 0)
  );
  const completedFocuses = nation.completedFocusIds?.length ?? 0;
  const totalFocuses = getNationalFocusCatalogForNation(
    nation.id,
    gameMode
  ).length;
  const manpower = formatTroopsShort(Math.floor(nation.manpower || 0));

  return [
    {
      key: 'war_exhaustion',
      emblemId: 'war',
      shortValue: `%${warExhaustion}`,
      valueColorClass: warExhaustion >= 60 ? 'text-rose-300' : 'text-amber-300',
      label: 'Savaş Yorgunluğu',
      detail: `Savaş yorgunluğu: %${warExhaustion} / 100`,
    },
    {
      key: 'tech_points',
      emblemId: 'advantages_crest',
      shortValue: String(unspentTechPoints),
      valueColorClass: 'text-sky-300',
      label: 'Teknoloji Puanı',
      detail: `Harcanabilir teknoloji avantaj puanı: ${unspentTechPoints}`,
    },
    {
      key: 'focuses',
      emblemId: 'reforms_edict',
      shortValue: `${completedFocuses}/${totalFocuses}`,
      valueColorClass: 'text-[#e0b86e]',
      label: 'Açılan Odaklar',
      detail: `${completedFocuses} / ${totalFocuses} ulusal odak tamamlandı`,
    },
    {
      key: 'manpower_pool',
      emblemId: 'manpower',
      shortValue: manpower,
      valueColorClass: 'text-[#fbf4e4]',
      label: 'İnsan Gücü',
      detail: `Yedek insan gücü: ${manpower}`,
    },
  ];
}
