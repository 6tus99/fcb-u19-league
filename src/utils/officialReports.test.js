import { officialDuty, DUTY_LABELS } from './officialReports';
import { isDashboardPath } from './dashboardAccess';
import { dashboardForRole } from '../components/ProtectedRoute';

test('reports each assigned duty explicitly and rejects unrelated officials', () => {
  const match={referee_id:'ref',assistant_referee_1_id:'a1',assistant_referee_2_id:'a2'};
  expect(officialDuty(match,'ref')).toBe('centre');
  expect(officialDuty(match,'a1')).toBe('assistant_1');
  expect(officialDuty(match,'a2')).toBe('assistant_2');
  expect(officialDuty(match,'other')).toBeNull();
  expect(officialDuty(match,null)).toBeNull();
  expect(DUTY_LABELS.assistant_1).toMatch(/linesman/);
});
test('Official dashboard is role-gated and covered by the dashboard PIN boundary', () => {
  expect(dashboardForRole('official')).toBe('/official');
  expect(isDashboardPath('/official')).toBe(true);
  expect(isDashboardPath('/official/assigned')).toBe(true);
  expect(isDashboardPath('/officials')).toBe(false);
});
