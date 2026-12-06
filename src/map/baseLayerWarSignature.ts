import type { ActiveWar, MapMode } from '../types/game';

/**
 * v1.7.16 — Savaş hâlinde FPS düşüşünün kökü.
 *
 * `computeBaseLayerVisualHash` hızlı yolunun tek koşulu referans eşitliğiydi
 * (`wars === lastVisualHashInputs.wars`). Savaş varken her tick savaş skoru ve
 * kayıpları güncellediği için `wars` dizisinin kimliği saniyede birkaç kez
 * değişiyor, bu da 1.300+ vilayet üzerinde tam hash turunu (string karıştırma
 * dâhil) her karede yeniden çalıştırıyordu. Ölçüm: savaş durumuna girmek tek
 * başına ortalama FPS'i %22 düşürüyor (47 → 37); muharebe işaretlerinin ek
 * maliyeti yok.
 *
 * Çözüm: taban katmanın görünümü yalnızca **kimin kiminle savaşta olduğuna**
 * bağlıdır. Bu imza, savaşların yalnızca yapısal alanlarını (id + taraflar +
 * tarafların büyüklüğü) toplar; savaş skoru, kayıp sayısı, başlangıç tick'i gibi
 * her gün değişen alanlar imzaya girmez.
 *
 * İmza birkaç düzine savaş için O(savaş) — 3.000+ vilayette tam hash turundan
 * üç büyüklük mertebesi ucuz.
 */
export function computeWarStructureSignature(
  wars: ActiveWar[] | undefined,
  mapMode: MapMode,
  playerNationId: string
): string {
  if (!wars || wars.length === 0) return '0';

  // WARS / DIPLOMATIC modlarında tüm savaşların tarafları görünür renkleri etkiler.
  // Diğer modlarda yalnızca oyuncunun taraf olduğu savaşlar düşman tonlaması üretir.
  const allWars = mapMode === 'WARS' || mapMode === 'DIPLOMATIC';

  let out = '';
  let count = 0;
  for (let i = 0; i < wars.length; i++) {
    const w = wars[i];
    if (!w) continue;
    if (!allWars) {
      const involvesPlayer =
        w.attackers?.includes(playerNationId) || w.defenders?.includes(playerNationId);
      if (!involvesPlayer) continue;
    }
    count += 1;
    const attackers = w.attackers ?? [];
    const defenders = w.defenders ?? [];
    out += `${w.id}|${attackers.length}|${defenders.length}`;
    if (allWars) {
      // Tarafların kimliği de rengi belirler; sıra sabit olduğu için ek maliyet yok.
      for (let a = 0; a < attackers.length; a++) out += `,${attackers[a]}`;
      for (let d = 0; d < defenders.length; d++) out += `;${defenders[d]}`;
    }
    out += '~';
  }
  return count === 0 ? '0' : `${count}:${out}`;
}
