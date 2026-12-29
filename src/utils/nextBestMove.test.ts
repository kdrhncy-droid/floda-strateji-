import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRightTraySummary, pickPrimaryCoreLoopAlert } from './nextBestMove';
import type { SmartCoreLoopAlert } from '../engine/gameplayFeelAndAlerts';

const makeAlert = (
  kind: SmartCoreLoopAlert['kind'],
  actionLabel: string,
  severity: SmartCoreLoopAlert['severity'] = 'gold'
): SmartCoreLoopAlert => ({
  id: `alert-${kind}`,
  kind,
  severity,
  title: kind,
  detail: `${kind} detail`,
  actionLabel,
});

test('pickPrimaryCoreLoopAlert picks peace over coalition, research, construction and bloc', () => {
  assert.equal(pickPrimaryCoreLoopAlert([]), null);

  const all: SmartCoreLoopAlert[] = [
    makeAlert('RIVAL_BLOC', 'Blok İncele', 'amber'),
    makeAlert('IDLE_CONSTRUCTION', 'İnşaat Seç', 'amber'),
    makeAlert('IDLE_RESEARCH', 'Araştır', 'gold'),
    makeAlert('COALITION_THREAT', 'Koalisyon', 'rose'),
    makeAlert('PEACE_READY', 'Barış Masası', 'gold'),
  ];

  assert.equal(pickPrimaryCoreLoopAlert(all)?.kind, 'PEACE_READY');
  assert.equal(
    pickPrimaryCoreLoopAlert(all.filter((a) => a.kind !== 'PEACE_READY'))?.kind,
    'COALITION_THREAT'
  );
  assert.equal(
    pickPrimaryCoreLoopAlert(
      all.filter((a) => a.kind !== 'PEACE_READY' && a.kind !== 'COALITION_THREAT')
    )?.kind,
    'IDLE_RESEARCH'
  );
});

test('buildRightTraySummary shows single next move or quiet envoy summary', () => {
  const peace = makeAlert('PEACE_READY', 'Barış Masası', 'gold');

  assert.deepEqual(buildRightTraySummary(peace, 3, 2), {
    primaryLabel: 'Barış Masası',
    secondaryCountLabel: '+2 · 2 Elçi',
  });

  assert.deepEqual(buildRightTraySummary(peace, 1, 0), {
    primaryLabel: 'Barış Masası',
    secondaryCountLabel: null,
  });

  assert.deepEqual(buildRightTraySummary(null, 0, 1), {
    primaryLabel: '1 Elçi',
    secondaryCountLabel: null,
  });

  assert.deepEqual(buildRightTraySummary(null, 0, 0), {
    primaryLabel: '',
    secondaryCountLabel: null,
  });
});
