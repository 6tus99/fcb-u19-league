// Squad identities are not login accounts. Never match/link people by name.
export function mergeSquad(profiles = [], squad = []) {
  const linked = new Set(squad.map(p => p.profile_id).filter(Boolean));
  return [
    ...profiles.filter(p => !linked.has(p.id)),
    ...squad.map(p => ({ ...p, id: p.id, squad_player_id: p.id, role: 'player', account_linked: Boolean(p.profile_id) })),
  ].sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
}
export function playerEventIdentity(player) {
  return player?.squad_player_id
    ? { p_player_id: null, p_squad_player_id: player.squad_player_id }
    : { p_player_id: player?.id || null };
}
export function requestPlayerName(request) {
  return request.player_name || request.squad_player?.full_name || request.player?.full_name || 'Unknown player';
}
