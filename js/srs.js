import { APP_CONFIG } from './config.js';

export function createEmptyProgress(kanji) {
  return {
    kanji,
    streak: 0,
    completedInRound: false,
    completedRounds: 0,
    inWrongNote: false,
    wrongCount: 0,
    correctCount: 0,
    nextReviewAt: 0,
    lastAnsweredAt: 0
  };
}

/**
 * 정답/오답 판정을 반영해 SRS 복습 큐 상태와 당회차 완료 여부를 갱신.
 */
export function applyAnswer(existing, kanji, isCorrect, now = Date.now()) {
  const rec = existing ? { ...existing } : createEmptyProgress(kanji);
  rec.lastAnsweredAt = now;

  if (isCorrect) {
    rec.correctCount += 1;
    rec.streak += 1;

    if (rec.streak >= APP_CONFIG.SRS_STREAK_TO_COMPLETE) {
      if (!rec.completedInRound) {
        rec.completedInRound = true;
        rec.completedRounds += 1;
      }
      rec.inWrongNote = false;
      rec.nextReviewAt = 0;
    } else {
      const intervalIdx = Math.min(rec.streak - 1, APP_CONFIG.SRS_INTERVALS_MS.length - 1);
      rec.nextReviewAt = now + APP_CONFIG.SRS_INTERVALS_MS[intervalIdx];
    }
  } else {
    rec.wrongCount += 1;
    rec.streak = 0;
    rec.inWrongNote = true;
    rec.completedInRound = false;
    rec.nextReviewAt = now + APP_CONFIG.SRS_INTERVALS_MS[0]; // 1분 뒤 재출제 큐
  }

  return rec;
}

export function getDueQueue(dataset, progressMap, now = Date.now()) {
  return dataset.filter((item) => {
    const rec = progressMap[item.kanji];
    if (!rec || rec.completedInRound) return false;
    return rec.nextReviewAt > 0 && rec.nextReviewAt <= now;
  });
}

export function getWrongNoteItems(dataset, progressMap) {
  return dataset
    .filter((item) => progressMap[item.kanji]?.inWrongNote)
    .sort((a, b) => (progressMap[b.kanji]?.wrongCount || 0) - (progressMap[a.kanji]?.wrongCount || 0));
}

export function countCompletedInRound(dataset, progressMap) {
  let count = 0;
  for (const item of dataset) {
    if (progressMap[item.kanji]?.completedInRound) count += 1;
  }
  return count;
}

/**
 * 한 회차를 모두 완료했거나 사용자가 다음 회차 초기화를 요청한 경우 진행 상태를 초기화.
 */
export function buildResetForNextRound(dataset, progressMap) {
  const updated = [];
  for (const item of dataset) {
    const rec = progressMap[item.kanji]
      ? { ...progressMap[item.kanji] }
      : createEmptyProgress(item.kanji);
    rec.streak = 0;
    rec.completedInRound = false;
    rec.nextReviewAt = 0;
    updated.push(rec);
  }
  return updated;
}
