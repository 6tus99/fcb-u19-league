export const HALF_MINUTES = 40;
export const HALF_MS = HALF_MINUTES * 60000;
export function formatClock(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
// Input comes from the authenticated server snapshot, never the device's wall
// clock or the scheduled fixture time. Recording an allowance does not reset it.
export function matchClockState(snapshot, serverNow) {
  if (!snapshot) return null;
  if (snapshot.status === 'finished') return { finished: true, label: 'Full time', running: false, autoMinute: null };
  if (snapshot.status !== 'live') return null;
  const start = Date.parse(snapshot.started_at);
  if (!Number.isFinite(start) || !Number.isFinite(serverNow)) return { unavailable: true, label: 'Start time not recorded', autoMinute: null, running: false };
  const second = Date.parse(snapshot.second_half_started_at);
  const inSecond = Number.isFinite(second) && second >= start;
  const halfEnd = Date.parse(snapshot.half_ended_at);
  const halftime = !inSecond && Number.isFinite(halfEnd) && halfEnd >= start;
  const elapsed = Math.max(0, (halftime ? Math.min(halfEnd, serverNow) : serverNow) - (inSecond ? second : start));
  const added = elapsed >= HALF_MS;
  return {
    main: formatClock(Math.min(elapsed, HALF_MS)),
    added: added ? formatClock(elapsed - HALF_MS) : null,
    half: inSecond ? 2 : 1,
    label: halftime ? 'Half time' : `${inSecond ? '2nd' : '1st'} half${added ? ' · Added time' : ''}`,
    running: !halftime,
    autoMinute: (inSecond ? HALF_MINUTES : 0) + Math.floor(elapsed / 60000),
  };
}
