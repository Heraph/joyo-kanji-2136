import { APP_CONFIG, getCycleDay, getTodayKey } from './config.js';
import { LocalStore } from './db.js';
import { playCorrectSound, playWrongSound, speakJapanese } from './audio.js';
import { playStrokeAnimation, resetStrokeStage } from './strokes.js';
import {
  applyAnswer,
  buildResetForNextRound,
  countCompletedInRound,
  getDueQueue,
  getWrongNoteItems
} from './srs.js';
import { renderDex, renderHome, renderWrongList, spawnCorrectParticles } from './ui.js';

const store = new LocalStore();
let dataset = [];
let progressMap = {};
let appState = null;
let dailyLog = null;
let settings = { soundEnabled: true };

let quizMode = 'random'; // 'random' | 'srs' | 'wrong'
let currentQuestion = null;
let answeredCurrent = false;
let modalItem = null;
let deferredInstallPrompt = null;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildAgentSummary() {
  const studiedToday = (dailyLog.studied || []).length;
  const completedInRound = countCompletedInRound(dataset, progressMap);
  const wrongCount = getWrongNoteItems(dataset, progressMap).length;
  const srsDueCount = getDueQueue(dataset, progressMap).length;

  return {
    updatedAt: new Date().toISOString(),
    date: getTodayKey(),
    cycleDay: getCycleDay(appState.cycleStartDate),
    cycleDaysTotal: APP_CONFIG.CYCLE_DAYS,
    dailyQuota: APP_CONFIG.DAILY_QUOTA,
    studiedToday,
    remainingToday: Math.max(0, APP_CONFIG.DAILY_QUOTA - studiedToday),
    dailyQuotaCompleted: studiedToday >= APP_CONFIG.DAILY_QUOTA,
    currentRound: appState.currentRound,
    completedRounds: appState.completedRounds,
    completedInRound,
    targetTotal: APP_CONFIG.TOTAL_JOYO_KANJI,
    loadedPoolSize: dataset.length,
    wrongNoteCount: wrongCount,
    srsDueCount
  };
}

function syncAllViews() {
  const summary = buildAgentSummary();
  store.saveAgentSummary(summary);
  renderHome({ dataset, progressMap, appState, dailyLog, summary });
  renderWrongList({ dataset, progressMap, onOpenDetail: openDexModal });
  renderDex({ dataset, progressMap, onOpenDetail: openDexModal });
}

function switchTab(tabName) {
  document.querySelectorAll('.view').forEach((el) => {
    el.classList.toggle('active', el.id === `view-${tabName}`);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  if (tabName === 'quiz' && !currentQuestion) {
    loadNextQuestion();
  }
  if (tabName !== 'quiz') {
    syncAllViews();
  }
}

function pickCandidatePool() {
  const now = Date.now();
  if (quizMode === 'wrong') {
    const wrong = getWrongNoteItems(dataset, progressMap);
    return wrong.length > 0 ? wrong : dataset;
  }
  if (quizMode === 'srs') {
    const due = getDueQueue(dataset, progressMap, now);
    if (due.length > 0) return due;
  }
  const incomplete = dataset.filter((item) => !progressMap[item.kanji]?.completedInRound);
  return incomplete.length > 0 ? incomplete : dataset;
}

function pickOptions(target) {
  const distractors = shuffle(dataset.filter((item) => item.kanji !== target.kanji)).slice(0, 3);
  return shuffle([target, ...distractors]);
}

function loadNextQuestion() {
  if (dataset.length < 4) return;

  answeredCurrent = false;
  const pool = pickCandidatePool();
  const target = pool[Math.floor(Math.random() * pool.length)];
  currentQuestion = target;

  const rec = progressMap[target.kanji];
  const completedCount = countCompletedInRound(dataset, progressMap);
  const modeLabelMap = { random: '전체 랜덤', srs: '복습 큐(SRS)', wrong: '오답 집중' };

  document.getElementById('quiz-mode-badge').textContent = modeLabelMap[quizMode] || '전체 랜덤';
  document.getElementById('quiz-srs-badge').textContent = `연속 정답 ${rec?.streak || 0} / ${APP_CONFIG.SRS_STREAK_TO_COMPLETE}`;
  document.getElementById('quiz-counter').textContent = `${completedCount} / ${APP_CONFIG.TOTAL_JOYO_KANJI}`;

  const glyphEl = document.getElementById('kanji-glyph');
  const stageEl = document.getElementById('stroke-stage');
  const hintEl = document.getElementById('stroke-hint');
  glyphEl.textContent = target.kanji;
  resetStrokeStage({ glyphEl, stageEl, hintEl });

  const quizCard = document.getElementById('quiz-card');
  quizCard.classList.remove('pulse-correct', 'pulse-wrong');

  const feedbackPanel = document.getElementById('feedback-panel');
  feedbackPanel.classList.add('hidden');
  document.getElementById('tts-notice').classList.add('hidden');

  const optionsGrid = document.getElementById('options-grid');
  optionsGrid.innerHTML = '';
  const options = pickOptions(target);
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-btn';
    btn.textContent = opt.meaning;
    btn.dataset.kanji = opt.kanji;
    btn.addEventListener('click', () => handleSelectOption(opt.kanji, btn));
    optionsGrid.appendChild(btn);
  }
}

async function handleSelectOption(selectedKanji, clickedBtn) {
  if (answeredCurrent || !currentQuestion) return;
  answeredCurrent = true;

  const isCorrect = selectedKanji === currentQuestion.kanji;
  const quizCard = document.getElementById('quiz-card');

  // 오타 취소/실수 방지 없이 즉시 확정
  document.querySelectorAll('.option-btn').forEach((btn) => {
    btn.disabled = true;
    if (btn.dataset.kanji === currentQuestion.kanji) {
      btn.classList.add('correct');
    } else if (btn === clickedBtn && !isCorrect) {
      btn.classList.add('wrong');
    }
  });

  if (isCorrect) {
    playCorrectSound(settings.soundEnabled);
    quizCard.classList.add('pulse-correct');
    spawnCorrectParticles(clickedBtn);
  } else {
    playWrongSound(settings.soundEnabled);
    quizCard.classList.add('pulse-wrong');
  }

  // SRS 및 오답노트 갱신
  const updatedRec = applyAnswer(progressMap[currentQuestion.kanji], currentQuestion.kanji, isCorrect);
  progressMap[currentQuestion.kanji] = updatedRec;
  await store.putProgress(updatedRec);

  // 일일 학습량 갱신
  if (!dailyLog.studied.includes(currentQuestion.kanji)) {
    dailyLog.studied.push(currentQuestion.kanji);
  }
  if (updatedRec.completedInRound && !dailyLog.completed.includes(currentQuestion.kanji)) {
    dailyLog.completed.push(currentQuestion.kanji);
  }
  dailyLog.answers = (dailyLog.answers || 0) + 1;
  await store.saveDailyLog(dailyLog);

  // 회차 완주 체크 및 다음 회차 초기화
  const completedNow = countCompletedInRound(dataset, progressMap);
  let roundClearedMsg = '';
  if (completedNow >= dataset.length && dataset.length > 0) {
    appState.completedRounds += 1;
    appState.currentRound += 1;
    await store.setMeta('app_state', appState);
    const resetRecords = buildResetForNextRound(dataset, progressMap);
    await store.putProgressBatch(resetRecords);
    resetRecords.forEach((r) => { progressMap[r.kanji] = r; });
    roundClearedMsg = `축하합니다! 회차를 완주해 ${appState.currentRound}회차로 초기화되었습니다.`;
  }

  // 선택 직후 상세 정보 표시 (정답·오답 무관)
  const verdictEl = document.getElementById('feedback-verdict');
  verdictEl.textContent = isCorrect ? '정답' : '오답 · 오답 노트 저장됨';
  verdictEl.className = `verdict-badge ${isCorrect ? 'ok' : 'ng'}`;
  document.getElementById('feedback-meaning').textContent = `${currentQuestion.kanji} — ${currentQuestion.meaning}`;
  document.getElementById('detail-primary-reading').textContent = currentQuestion.primaryReading;
  document.getElementById('detail-on-readings').textContent =
    currentQuestion.onReadings?.length ? currentQuestion.onReadings.join(', ') : '-';
  document.getElementById('detail-kun-readings').textContent =
    currentQuestion.kunReadings?.length ? currentQuestion.kunReadings.join(', ') : '-';

  document.getElementById('example-ja').textContent = currentQuestion.example.ja;
  document.getElementById('example-yomi').textContent = currentQuestion.example.yomi;
  document.getElementById('example-ko').textContent = currentQuestion.example.ko;

  document.getElementById('detail-srs-status').textContent = roundClearedMsg
    ? roundClearedMsg
    : updatedRec.completedInRound
      ? '당회차 완료 처리됨!'
      : `복습 큐 연속 정답 ${updatedRec.streak} / ${APP_CONFIG.SRS_STREAK_TO_COMPLETE}`;

  document.getElementById('quiz-srs-badge').textContent =
    `연속 정답 ${updatedRec.streak} / ${APP_CONFIG.SRS_STREAK_TO_COMPLETE}`;
  document.getElementById('feedback-panel').classList.remove('hidden');

  syncAllViews();
}

function openDexModal(item) {
  modalItem = item;
  const rec = progressMap[item.kanji];
  const badge = document.getElementById('modal-round-badge');
  const rounds = rec?.completedRounds || 0;
  badge.textContent = rounds >= 8 ? `마스터 (${rounds}회)` : rounds > 0 ? `${rounds}회 완료` : '미완료';

  const glyphEl = document.getElementById('modal-kanji-glyph');
  const stageEl = document.getElementById('modal-stroke-stage');
  glyphEl.textContent = item.kanji;
  resetStrokeStage({ glyphEl, stageEl, hintEl: document.querySelector('#modal-kanji-stage .stroke-hint') });

  document.getElementById('modal-kanji-title').textContent = `${item.kanji} — ${item.meaning}`;
  document.getElementById('modal-readings').textContent =
    `대표: ${item.primaryReading} | 음: ${(item.onReadings || []).join(', ') || '-'} | 훈: ${(item.kunReadings || []).join(', ') || '-'}`;
  document.getElementById('modal-example-ja').textContent = item.example.ja;
  document.getElementById('modal-example-yomi').textContent = item.example.yomi;
  document.getElementById('modal-example-ko').textContent = item.example.ko;

  document.getElementById('dex-modal').classList.remove('hidden');
}

function closeDexModal() {
  document.getElementById('dex-modal').classList.add('hidden');
  modalItem = null;
}

function bindEvents() {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btn-start-quiz').addEventListener('click', () => {
    quizMode = 'random';
    switchTab('quiz');
    loadNextQuestion();
  });

  document.getElementById('btn-start-srs').addEventListener('click', () => {
    quizMode = 'srs';
    switchTab('quiz');
    loadNextQuestion();
  });

  document.getElementById('btn-study-wrong').addEventListener('click', () => {
    quizMode = 'wrong';
    switchTab('quiz');
    loadNextQuestion();
  });

  document.getElementById('btn-next-question').addEventListener('click', () => loadNextQuestion());

  // 한자 영역 클릭 시 획순 재생
  const kanjiStage = document.getElementById('kanji-stage');
  const triggerMainStroke = () => {
    if (!currentQuestion) return;
    playStrokeAnimation({
      glyphEl: document.getElementById('kanji-glyph'),
      stageEl: document.getElementById('stroke-stage'),
      hintEl: document.getElementById('stroke-hint'),
      strokes: currentQuestion.strokes,
      kanji: currentQuestion.kanji
    });
  };
  kanjiStage.addEventListener('click', triggerMainStroke);
  kanjiStage.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerMainStroke();
    }
  });

  // 분리된 오디오 버튼
  document.getElementById('btn-audio-kanji').addEventListener('click', () => {
    if (!currentQuestion) return;
    const res = speakJapanese(currentQuestion.audioText || currentQuestion.primaryReading || currentQuestion.kanji, { rate: 0.85 });
    const notice = document.getElementById('tts-notice');
    if (res.message) {
      notice.textContent = res.message;
      notice.classList.remove('hidden');
    } else {
      notice.classList.add('hidden');
    }
  });

  document.getElementById('btn-audio-sentence').addEventListener('click', () => {
    if (!currentQuestion) return;
    const res = speakJapanese(currentQuestion.example.ja, { rate: 0.92 });
    const notice = document.getElementById('tts-notice');
    if (res.message) {
      notice.textContent = res.message;
      notice.classList.remove('hidden');
    } else {
      notice.classList.add('hidden');
    }
  });

  // 효과음 토글
  const soundBtn = document.getElementById('btn-sound-toggle');
  soundBtn.textContent = settings.soundEnabled ? '🔊' : '🔇';
  soundBtn.addEventListener('click', () => {
    settings.soundEnabled = !settings.soundEnabled;
    soundBtn.textContent = settings.soundEnabled ? '🔊' : '🔇';
    store.saveSettings(settings);
  });

  // AI 에이전트 상태 요약 복사
  document.getElementById('btn-copy-summary').addEventListener('click', async () => {
    const text = JSON.stringify(buildAgentSummary(), null, 2);
    try {
      await navigator.clipboard.writeText(text);
      const btn = document.getElementById('btn-copy-summary');
      btn.textContent = '복사됨';
      setTimeout(() => { btn.textContent = 'JSON 복사'; }, 1400);
    } catch {
      alert('클립보드 복사에 실패했습니다. 화면의 JSON을 직접 선택해 복사해 주세요.');
    }
  });

  // 모달 이벤트
  document.getElementById('modal-close').addEventListener('click', closeDexModal);
  document.getElementById('modal-backdrop').addEventListener('click', closeDexModal);
  document.getElementById('modal-kanji-stage').addEventListener('click', () => {
    if (!modalItem) return;
    playStrokeAnimation({
      glyphEl: document.getElementById('modal-kanji-glyph'),
      stageEl: document.getElementById('modal-stroke-stage'),
      hintEl: document.querySelector('#modal-kanji-stage .stroke-hint'),
      strokes: modalItem.strokes,
      kanji: modalItem.kanji
    });
  });
  document.getElementById('modal-audio-kanji').addEventListener('click', () => {
    if (modalItem) speakJapanese(modalItem.audioText || modalItem.primaryReading || modalItem.kanji, { rate: 0.85 });
  });
  document.getElementById('modal-audio-sentence').addEventListener('click', () => {
    if (modalItem) speakJapanese(modalItem.example.ja, { rate: 0.92 });
  });

  // 데이터 백업 및 초기화
  document.getElementById('btn-export-data').addEventListener('click', () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      appState,
      dailyLog,
      progress: progressMap
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `joyo-kanji-backup-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('btn-reset-round').addEventListener('click', async () => {
    if (!confirm('현재 회차 진행 상태를 초기화하고 다음 회차로 진입할까요? (누적 회차·도감 색상은 유지됩니다.)')) return;
    appState.completedRounds += 1;
    appState.currentRound += 1;
    await store.setMeta('app_state', appState);
    const resetRecords = buildResetForNextRound(dataset, progressMap);
    await store.putProgressBatch(resetRecords);
    resetRecords.forEach((r) => { progressMap[r.kanji] = r; });
    syncAllViews();
    currentQuestion = null;
  });

  document.getElementById('btn-reset-all').addEventListener('click', async () => {
    if (!confirm('모든 학습 기록, 오답 노트, 도감 회차 색상을 완전히 초기화할까요?')) return;
    await store.clearAll();
    appState = await store.getMeta('app_state');
    progressMap = {};
    dailyLog = await store.getDailyLog();
    syncAllViews();
    currentQuestion = null;
  });

  // PWA 설치 프롬프트
  const installBtn = document.getElementById('btn-install-pwa');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.classList.remove('hidden');
  });
  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.classList.add('hidden');
  });
}

async function init() {
  await store.init();
  settings = store.getSettings();
  appState = await store.getMeta('app_state');
  progressMap = await store.getAllProgress();
  dailyLog = await store.getDailyLog();

  const res = await fetch(APP_CONFIG.DATA_URL);
  const raw = await res.json();
  dataset = Array.isArray(raw.items) ? raw.items : [];

  bindEvents();
  syncAllViews();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init().catch((err) => {
  console.error('앱 초기화 오류:', err);
  alert('데이터를 불러오는 중 오류가 발생했습니다. 로컬 서버(http://localhost) 환경에서 실행했는지 확인해 주세요.');
});
