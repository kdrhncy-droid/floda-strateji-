/** Relation colors are independent of the army's attack order and national flag. */
export function armyPlateTone(relation: 'player' | 'ally' | 'enemy' | 'neutral' | 'rebel') {
  switch (relation) {
    case 'player': return { background: '#102f25', accent: '#6ee7b7' };
    case 'ally': return { background: '#102d45', accent: '#38bdf8' };
    case 'enemy': return { background: '#501820', accent: '#fb7185' };
    case 'rebel': return { background: '#40131d', accent: '#fb7185' };
    default: return { background: '#1e293b', accent: '#cbd5e1' };
  }
}
