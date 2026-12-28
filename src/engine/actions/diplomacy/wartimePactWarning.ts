import type { DiplomaticProposalEvaluation } from '../../diplomaticProposalEngine';
import { cleanNationName } from '../../../utils/formatters';

/**
 * Returns a concise Turkish wartime alert string whenever a diplomatic pact
 * proposal is blocked or rejected due to an active war.
 */
export function resolveWartimePactWarningText(
  evaluation: DiplomaticProposalEvaluation | null | undefined,
  peerNationName: string
): string | null {
  if (!evaluation || evaluation.isCancellation || evaluation.willAccept) {
    return null;
  }
  const cleanPeer = cleanNationName(peerNationName);
  if (evaluation.hardBlockers.some((b) => b.id === 'active_war')) {
    return `Şu anda ${cleanPeer} ile savaştasınız! Barış yapmadan bu anlaşma imzalanamaz.`;
  }
  if (evaluation.hardBlockers.some((b) => b.id === 'allied_with_war_enemy')) {
    return `Şu anda savaştasınız! ${cleanPeer} savaş düşmanınızla müttefik olduğu için paktı reddetti.`;
  }
  if (evaluation.factors.some((f) => f.id === 'actor_at_war' && f.delta < 0)) {
    return `Şu anda savaştasınız! ${cleanPeer} aktif savaşınız nedeniyle paktı kabul etmiyor.`;
  }
  return null;
}
