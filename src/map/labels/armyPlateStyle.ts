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

/** Keep each nation's hue while limiting brightness for legible white text. */
export function armyPlateBackground(color?: string): string {
  const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color?.trim() || '');
  if (!match) return '#26313b';
  const raw = match[1].length === 3
    ? [...match[1]].map((ch) => ch + ch).join('')
    : match[1];
  const channels = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16));
  const factor = Math.min(1, 110 / Math.max(1, ...channels));
  return `#${channels.map((channel) => Math.round(channel * factor).toString(16).padStart(2, '0')).join('')}`;
}
