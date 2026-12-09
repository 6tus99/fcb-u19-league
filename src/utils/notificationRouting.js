import { isDashboardPath } from './dashboardAccess';
// Legacy notifications have no category column. Route by existing destination
// first, then exact league workflow titles for older '/' destinations.
export function notificationChannel(notice) {
  const link = String(notice?.link || '').split(/[?#]/)[0];
  const title = String(notice?.title || '').trim();
  if (/^\/messages(?:\/|$)/.test(link) || /^new message from\b/i.test(title)) return 'messages';
  if (/^\/(?:fan\/betting|bets|betting)(?:\/|$)/.test(link) || /^(?:bet (?:won|lost|placed|settled|refunded|cancelled)|betting\b)/i.test(title)) return 'betting';
  if (isDashboardPath(link) || /^(?:new player addition request|player addition (?:approved|declined|rejected)|new transfer request|transfer (?:approved|declined|rejected)|player account link(?: request| approved| rejected)|you have been added to a team|new player joined your team|player left your team|new (?:match|official) assignment|official report submitted)$/i.test(title)) return 'dashboard';
  return 'general';
}
export function dashboardNoticeTarget(notice, roleHome) {
  const link = String(notice?.link || '');
  return isDashboardPath(link.split(/[?#]/)[0]) ? link : roleHome;
}
