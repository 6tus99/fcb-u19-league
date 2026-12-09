export const MAIN_POSITIONS = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'];
export const MAX_BATCH_PLAYERS = 100;
const aliases = { gk: 'Goalkeeper', goalkeeper: 'Goalkeeper', df: 'Defender', defender: 'Defender', mf: 'Midfielder', midfielder: 'Midfielder', fw: 'Forward', forward: 'Forward' };
export function parsePlayerLines(text) {
  return text.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const [name = '', main = '', ...details] = line.split(/[|\t]/);
    return { full_name: name.trim(), main_position: aliases[main.trim().toLowerCase()] || main.trim(), detailed_position: details.join(' | ').trim() };
  });
}
export function validatePlayerBatch(rows) {
  if (!rows.length || rows.length > MAX_BATCH_PLAYERS) return 'Enter between 1 and 100 players.';
  const seen = new Set();
  for (let i = 0; i < rows.length; i++) {
    const p = rows[i], name = p.full_name.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 150) return `Player ${i + 1}: enter a name of 2–150 characters.`;
    if (!MAIN_POSITIONS.includes(p.main_position)) return `Player ${i + 1}: choose one of the four main positions.`;
    if (p.detailed_position.trim().length > 100) return `Player ${i + 1}: optional details must be at most 100 characters.`;
    if (seen.has(name.toLocaleLowerCase())) return `Player ${i + 1}: duplicate name in this batch. Check the names before submitting.`;
    seen.add(name.toLocaleLowerCase());
  }
  return '';
}
export function newBatchId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16); window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
