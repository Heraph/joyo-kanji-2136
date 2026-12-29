import { APP_CONFIG, getRoundTier, getCycleDay } from './config.js';
import { countCompletedInRound, getDueQueue, getWrongNoteItems } from './srs.js';

export function spawnCorrectParticles(anchorEl) {
  const layer = document.getElementById('fx-layer');
  if (!layer) return;

  const rect = anchorEl
    ? anchorEl.getBoundingClientRect()
    : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const colors = ['#4ade80', '#38bdf8', '#facc15', '#c084fc', '#ffffff'];

  for (let i = 0; i < 18; i += 1) {
    const dot = document.createElement('span');
    dot.className = 'fx-particle';
    const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.2;
    const dist = 50 + Math.random() * 90;
    dot.style.left = `${cx}px`;
    dot.style.top = `${cy}px`;
    dot.style.background = colors[i % colors.length];
    dot.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    dot.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    layer.appendChild(dot);
    setTimeout(() => dot.remove(), 700);
  }
}

export function renderHome({ dataset, progressMap, appState, dailyLog, summary }) {
  const day = getCycleDay(appState.cycleStartDate);
  const completedCount = countCompletedInRound(dataset, progressMap);
  const dueItems = getDueQueue(dataset, progressMap);
  const wrongItems = getWrongNoteItems(dataset, progressMap);
  const studiedToday = (dailyLog.studied || []).length;
  const quotaMet = studiedToday >= APP_CONFIG.DAILY_QUOTA;

  document.getElementById('header-subtitle').textContent = `오프라인 암기 퀴즈 · ${appState.currentRound}회차`;
  document.getElementById('cycle-badge').textContent = `3개월 사이클 · Day ${day} / ${APP_CONFIG.CYCLE_DAYS}`;
  document.getElementById('today-status-title').textContent = quotaMet
    ? '오늘의 할당량 완료!'
    : `오늘 ${APP_CONFIG.DAILY_QUOTA - studiedToday}자 남았습니다`;
  document.getElementById('today-status-desc').textContent = quotaMet
    ? '꾸준한 페이스를 유지했습니다. 원하면 랜덤 퀴즈나 복습을 이어갈 수 있어요.'
    : `3개월(90일) 완주 기준 하루 ${APP_CONFIG.DAILY_QUOTA}자씩 안분된 목표입니다.`;

  const checkEl = document.getElementById('today-check');
  const checkIcon = document.getElementById('today-check-icon');
  checkEl.classList.toggle('done', quotaMet);
  checkEl.classList.toggle('pending', !quotaMet);
  checkIcon.textContent = quotaMet ? '✓' : '○';

  document.getElementById('today-progress-text').textContent = `${studiedToday} / ${APP_CONFIG.DAILY_QUOTA}자`;
  document.getElementById('today-progress-bar').style.width = `${Math.min(100, (studiedToday / APP_CONFIG.DAILY_QUOTA) * 100)}%`;

  document.getElementById('round-progress-label').textContent = `${appState.currentRound}회차 완료 (2,136자 기준)`;
  document.getElementById('round-progress-text').textContent = `${completedCount} / ${APP_CONFIG.TOTAL_JOYO_KANJI}`;
  document.getElementById('round-progress-bar').style.width = `${Math.min(100, (completedCount / APP_CONFIG.TOTAL_JOYO_KANJI) * 100)}%`;

  document.getElementById('srs-due-count').textContent = String(dueItems.length);
  document.getElementById('stat-round').textContent = `${appState.currentRound}회차`;
  document.getElementById('stat-wrong-count').textContent = `${wrongItems.length}자`;
  document.getElementById('stat-due-count').textContent = `${dueItems.length}자`;
  document.getElementById('stat-total-rounds').textContent = `${appState.completedRounds}회`;

  document.getElementById('pool-notice').textContent =
    dataset.length < APP_CONFIG.TOTAL_JOYO_KANJI
      ? `현재 내장 샘플 데이터 ${dataset.length}자로 즉시 플레이 중입니다. (scripts/build_kanji_data.py로 2,136자 전체 데이터 생성 가능)`
      : `상용한자 전체 ${dataset.length}자 오프라인 데이터 로드 완료`;

  document.getElementById('info-pool-size').textContent = `${dataset.length}자`;
  document.getElementById('agent-summary-preview').textContent = JSON.stringify(summary, null, 2);
}

export function renderWrongList({ dataset, progressMap, onOpenDetail }) {
  const container = document.getElementById('wrong-list');
  const items = getWrongNoteItems(dataset, progressMap);

  if (items.length === 0) {
    container.innerHTML = '<p class="muted small center-text" style="padding: 20px 0;">저장된 오답이 없습니다. 퀴즈를 풀며 틀린 한자가 이곳에 자동으로 모입니다.</p>';
    return;
  }

  container.innerHTML = '';
  for (const item of items) {
    const rec = progressMap[item.kanji];
    const row = document.createElement('div');
    row.className = 'wrong-item';
    row.innerHTML = `
      <div class="wrong-item-left">
        <span class="wrong-glyph">${item.kanji}</span>
        <div>
          <strong>${item.meaning}</strong>
          <div class="muted small">대표: ${item.primaryReading} · 오답 ${rec.wrongCount}회 · 연속 ${rec.streak}/${APP_CONFIG.SRS_STREAK_TO_COMPLETE}</div>
        </div>
      </div>
      <button class="pill-btn" type="button">상세</button>
    `;
    row.querySelector('button').addEventListener('click', () => onOpenDetail(item));
    container.appendChild(row);
  }
}

export function renderDex({ dataset, progressMap, onOpenDetail }) {
  const grid = document.getElementById('dex-grid');
  const completedCount = countCompletedInRound(dataset, progressMap);
  document.getElementById('dex-progress-summary').textContent =
    `현재 회차 완료 ${completedCount} / ${APP_CONFIG.TOTAL_JOYO_KANJI} (로드된 풀 ${dataset.length}자)`;

  grid.innerHTML = '';
  for (const item of dataset) {
    const rec = progressMap[item.kanji];
    const tier = getRoundTier(rec?.completedRounds || 0);
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `dex-cell ${tier.cssClass}`.trim();
    cell.title = `${item.kanji} · ${item.meaning} (${tier.label})`;
    cell.innerHTML = `
      <span>${item.kanji}</span>
      ${tier.shortLabel ? `<span class="dex-sub">${tier.shortLabel}</span>` : ''}
    `;
    cell.addEventListener('click', () => onOpenDetail(item));
    grid.appendChild(cell);
  }
}
