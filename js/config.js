export const APP_CONFIG = {
  TOTAL_JOYO_KANJI: 2136,
  CYCLE_DAYS: 90,
  DAILY_QUOTA: Math.ceil(2136 / 90), // 24자/일
  SRS_STREAK_TO_COMPLETE: 3, // SRS 큐 연속 정답 3회 달성 시 당회차 완료
  SRS_INTERVALS_MS: [
    60 * 1000,            // 1연속: 1분 뒤
    10 * 60 * 1000,       // 2연속: 10분 뒤
    24 * 60 * 60 * 1000   // 3연속: 완료 처리 (다음 회차까지 보관)
  ],
  DB_NAME: 'joyo_kanji_2136_db',
  DB_VERSION: 1,
  SUMMARY_STORAGE_KEY: 'joyo_kanji_agent_summary',
  SETTINGS_STORAGE_KEY: 'joyo_kanji_settings',
  DATA_URL: './data/kanji_full.json'
};

export function getRoundTier(completedRounds) {
  if (!completedRounds || completedRounds <= 0) {
    return { level: 0, label: '미완료', shortLabel: '', cssClass: '' };
  }
  if (completedRounds === 1) return { level: 1, label: '1회차', shortLabel: '1', cssClass: 'round-1' };
  if (completedRounds === 2) return { level: 2, label: '2회차', shortLabel: '2', cssClass: 'round-2' };
  if (completedRounds === 3) return { level: 3, label: '3회차', shortLabel: '3', cssClass: 'round-3' };
  if (completedRounds === 4) return { level: 4, label: '4회차', shortLabel: '4', cssClass: 'round-4' };
  if (completedRounds === 5) return { level: 5, label: '5회차', shortLabel: '5', cssClass: 'round-5' };
  if (completedRounds === 6) return { level: 6, label: '6회차', shortLabel: '6', cssClass: 'round-6' };
  if (completedRounds === 7) return { level: 7, label: '7회차', shortLabel: '7', cssClass: 'round-7' };
  return { level: 8, label: `마스터 (${completedRounds}회)`, shortLabel: 'M', cssClass: 'round-8' };
}

export function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCycleDay(cycleStartDate) {
  if (!cycleStartDate) return 1;
  const start = new Date(`${cycleStartDate}T00:00:00`);
  const now = new Date(`${getTodayKey()}T00:00:00`);
  const diffDays = Math.floor((now - start) / (24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, diffDays);
}
