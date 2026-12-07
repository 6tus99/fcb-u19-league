export const DUTY_LABELS = { centre: 'Centre referee', assistant_1: 'Assistant referee 1 (linesman)', assistant_2: 'Assistant referee 2 (linesman)' };
export function officialDuty(match, officialId) {
  if (!officialId) return null;
  if (match.referee_id === officialId) return 'centre';
  if (match.assistant_referee_1_id === officialId) return 'assistant_1';
  if (match.assistant_referee_2_id === officialId) return 'assistant_2';
  return null;
}
