import { notificationChannel } from './notificationRouting';

export const FAN_NAVIGATION = [
  { to: '/fan', label: 'Home' }, { to: '/social', label: 'Pa-Stand' },
  { to: '/standings', label: 'Standings' }, { to: '/news', label: 'News' },
];
export const ROLE_NAVIGATION = {
  admin: [
    { to: '/admin', label: 'Dashboard' }, { to: '/admin/users', label: 'Users' },
    { to: '/admin/requests', label: 'Requests' }, { to: '/admin/teams', label: 'Teams' },
    { to: '/admin/matches', label: 'Matches' }, { to: '/admin/news', label: 'News Desk' },
    { to: '/admin/officials', label: 'Officials' }, { to: '/admin/settings', label: 'Settings' },
  ],
  manager: [{ to: '/manager', label: 'My Team' }, { to: '/manager/matches', label: 'Team Matches' }],
  commissioner: [{ to: '/commissioner/match-center', label: 'Match Center' }],
  official: [{ to: '/official', label: 'My assignments' }],
  player: [{ to: '/player', label: 'My Team' }, { to: '/player/matches', label: 'Team Matches' }],
  editor: [{ to: '/editor/news', label: 'News Desk' }],
};
export const dashboardSeenKey = (userId, role) => `fcb-dashboard-seen-${userId}:${role}`;
export function loadDashboardSeen(storage, key) {
  try {
    const ids = JSON.parse(storage.getItem(key) || '[]');
    return new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []);
  } catch { return new Set(); }
}
export function saveDashboardSeen(storage, key, ids) {
  try { storage.setItem(key, JSON.stringify([...ids])); } catch { /* Memory fallback; do not mark database rows read. */ }
}
export function unseenDashboardCount(notices, seen) {
  return notices.filter(n => notificationChannel(n) === 'dashboard' && !n.read_at && !seen.has(n.id)).length;
}
export function dashboardWorkflowTarget(notice, role) {
  const link = String(notice?.link || '').split(/[?#]/)[0], title = String(notice?.title || '');
  if (/^\/(?:admin\/requests)(?:\/|$)/.test(link) || /player addition|transfer|player account link|added to a team|joined your team|left your team/i.test(title)) {
    return role === 'admin' ? 'requests' : role === 'manager' ? 'squad' : 'team';
  }
  if (/report/i.test(title) || /\/reports(?:\/|$)/.test(link)) return 'reports';
  if (role === 'official' || /assignment/i.test(title)) return role === 'official' ? 'assignments' : 'matches';
  if (/^\/(?:admin|commissioner)\/.+(?:matches|live)/.test(link) || /^\/admin\/matches/.test(link)) return 'matches';
  if (/^\/(?:editor|admin)\/news/.test(link)) return 'newsdesk';
  if (/^\/manager(?:\/|$)/.test(link)) return 'squad';
  if (/^\/player(?:\/|$)/.test(link)) return 'team';
  return 'workflow';
}
