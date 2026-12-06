import type { TechAdvantageDefinition } from '../types/game';

/**
 * v1.7.13 — Diplomatik Kapasite medeniyet avantajı.
 *
 * İttifak ve saldırmazlık limitlerinin tek artırma yolu budur (3 kademe):
 * her kademe +1 ittifak ve +1 saldırmazlık paktı hakkı verir. Tanım, motor
 * dosyası şişmesin diye ayrı tutulur.
 */
export const DIPLOMATIC_CAPACITY_ADVANTAGE: TechAdvantageDefinition = {
  id: 'DIPLOMATIC_CAPACITY',
  name: 'Diplomatik Kapasite',
  shortLabel: 'Diplomatik Kapasite',
  category: 'ADMINISTRATION',
  maxTier: 3,
  perTierSummary: '+1 İttifak ve +1 Saldırmazlık Limiti',
  description:
    'Dışişleri teşkilatını ve daimî elçilik ağını genişletir. Her kademe, aynı anda sürdürebileceğiniz ittifak ve saldırmazlık paktı sayısını birer artırır (temel limit 1 ittifak / 2 saldırmazlık).',
  iconKey: 'handshake',
};
