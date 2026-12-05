import type { ArmyMovement, Territory } from '../../types/game';

/** Soft target, not a hard cap: defending separate provinces remains possible. */
export const AI_ARMY_SOFT_TARGET = 10;

export function countAiLandArmies(ownerId: string, territories: Iterable<Territory>, movements: ArmyMovement[] = []): number {
  let count = movements.filter((m) => m.ownerId === ownerId && !m.isNaval && m.troops > 0).length;
  for (const t of territories) {
    if (t.ownerId === ownerId && !t.rebelHeld && t.garrison > 0) {
      count += t.ownArmies?.length || 1;
    }
    count += (t.stationedArmies || []).filter((s) => s.ownerId === ownerId && s.troops > 0).length;
  }
  return count;
}

export function isSimpleAiStack(stack: NonNullable<Territory['ownArmies']>[number]): boolean {
  return !stack.name && !stack.donorNationId && !stack.techMultiplierOverride &&
    !stack.modernizedTierOverride && !stack.recoverTargetTroops;
}

/**
 * v1.7.9 — Birleştirme için "sade" tanımı gevşetildi.
 *
 * Savaş sonrası hayatta kalan birlikler "Ricat Alayı" adıyla ve
 * `recoverTargetTroops` işaretiyle ayrı bir yığın olarak bırakılıyordu. Eski
 * `isSimpleAiStack` bu iki alanı da "dokunma" saydığı için o eyaletteki
 * birleştirme tamamen bloke oluyordu: bir adet ricat alayı, 3-4 ordunun
 * birleşmesini engelliyor ve ülke 20+ küçük yığınla kalıyordu.
 *
 * Ad ve dolum işareti AI'nın kendi ürettiği geçici etiketlerdir; birleştirmeyi
 * engellemeleri gerekmez (birleşen yığın zaten büyük olduğu için dolum
 * işaretine ihtiyaç kalmaz). Bağış/teknoloji override'ları ise korunur, çünkü
 * birleştirme onların bonusunu kaybettirir.
 */
export function isAiMergeableStack(
  stack: NonNullable<Territory['ownArmies']>[number]
): boolean {
  return (
    stack.troops > 0 &&
    !stack.donorNationId &&
    !stack.techMultiplierOverride &&
    !stack.modernizedTierOverride
  );
}
