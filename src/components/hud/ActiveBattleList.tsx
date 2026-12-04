import React from 'react';
import { ActiveBattle, Nation, Territory } from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';

interface Props {
  battles: ActiveBattle[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  onOpen: (territoryId: string) => void;
}

/** Player-involved engagements only: never reveal unseen foreign troop counts. */
export const ActiveBattleList: React.FC<Props> = ({ battles, territories, nations, playerNationId, onOpen }) => {
  const entries = battles
    .filter((b) => b.attackerId === playerNationId || b.defenderId === playerNationId)
    .filter((b) => territories[b.territoryId])
    .map((b) => ({ id: b.territoryId, key: b.id, attacker: b.attackerId, defender: b.defenderId, left: b.attackerTroops, right: b.defenderTroops, siege: false }));
  const battleTerritories = new Set(battles.map((b) => b.territoryId));
  for (const t of Object.values(territories)) {
    const s = t.siege;
    if (!s || battleTerritories.has(t.id) || (s.attackerId !== playerNationId && s.defenderId !== playerNationId)) continue;
    entries.push({ id: t.id, key: `siege-${t.id}`, attacker: s.attackerId, defender: s.defenderId, left: s.attackerTroops, right: t.garrison, siege: true });
  }
  if (!entries.length) return null;
  return <section className="hud-active-battles" aria-label="Devam eden muharebe ve kuşatmalar">
    <div className="hud-active-battles-title">ÇATIŞMALAR · {entries.length}</div>
    <div className="hud-active-battles-scroll">
      {entries.map((entry) => <button type="button" key={entry.key} onClick={() => onOpen(entry.id)} className="hud-active-battle-row" aria-label={`${territories[entry.id].name} ${entry.siege ? 'kuşatması' : 'muharebesi'}, ${entry.left.toLocaleString('tr-TR')} ve ${entry.right.toLocaleString('tr-TR')} asker`}>
        <span className="hud-active-battle-name">{entry.siege ? 'Kuşatma' : 'Muharebe'} · {territories[entry.id].name}</span>
        <span className="hud-active-battle-counts">
          {nations[entry.attacker] && <NationFlagCanvasBadge nationId={entry.attacker} flagCode={nations[entry.attacker].flagCode} color={nations[entry.attacker].color} width={20} height={14} />}
          <strong>{Math.round(entry.left).toLocaleString('tr-TR')}</strong>
          <span aria-hidden="true">⚔</span>
          <strong>{Math.round(entry.right).toLocaleString('tr-TR')}</strong>
          {nations[entry.defender] && <NationFlagCanvasBadge nationId={entry.defender} flagCode={nations[entry.defender].flagCode} color={nations[entry.defender].color} width={20} height={14} />}
        </span>
      </button>)}
    </div>
  </section>;
};
