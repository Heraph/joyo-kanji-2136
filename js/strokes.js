const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * KanjiVG 호환 path 배열(viewBox 0 0 109 109)을 이용해 획순 애니메이션 재생.
 * 획 데이터가 없을 경우 글리프 펄스 fallback 안내를 표시.
 */
export function playStrokeAnimation({ glyphEl, stageEl, hintEl, strokes, kanji }) {
  if (!stageEl || !glyphEl) return;

  if (!Array.isArray(strokes) || strokes.length === 0) {
    if (hintEl) hintEl.textContent = '샘플 획순 데이터 준비 중 (KanjiVG 연동 가능)';
    glyphEl.animate(
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(1.06)', opacity: 0.7 },
        { transform: 'scale(1)', opacity: 1 }
      ],
      { duration: 420, easing: 'ease-out' }
    );
    return;
  }

  glyphEl.classList.add('hidden');
  stageEl.classList.remove('hidden');
  stageEl.innerHTML = '';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 109 109');
  svg.setAttribute('aria-label', `${kanji} 획순 애니메이션`);

  // 연한 가이드 밑그림
  const guideGroup = document.createElementNS(SVG_NS, 'g');
  guideGroup.setAttribute('fill', 'none');
  guideGroup.setAttribute('stroke', '#334155');
  guideGroup.setAttribute('stroke-width', '5');
  guideGroup.setAttribute('stroke-linecap', 'round');
  guideGroup.setAttribute('stroke-linejoin', 'round');

  // 애니메이션 본선
  const drawGroup = document.createElementNS(SVG_NS, 'g');
  drawGroup.setAttribute('fill', 'none');
  drawGroup.setAttribute('stroke', '#38bdf8');
  drawGroup.setAttribute('stroke-width', '5.5');
  drawGroup.setAttribute('stroke-linecap', 'round');
  drawGroup.setAttribute('stroke-linejoin', 'round');

  const pathEls = strokes.map((d) => {
    const guide = document.createElementNS(SVG_NS, 'path');
    guide.setAttribute('d', d);
    guideGroup.appendChild(guide);

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    drawGroup.appendChild(path);
    return path;
  });

  svg.appendChild(guideGroup);
  svg.appendChild(drawGroup);
  stageEl.appendChild(svg);

  // 각 획 길이 계산 후 순차 재생
  let elapsed = 0;
  pathEls.forEach((path, idx) => {
    const len = typeof path.getTotalLength === 'function' ? path.getTotalLength() : 100;
    path.style.strokeDasharray = `${len}`;
    path.style.strokeDashoffset = `${len}`;

    const duration = Math.min(580, Math.max(260, len * 3.8));
    setTimeout(() => {
      if (hintEl) hintEl.textContent = `획순 재생 중 (${idx + 1}/${pathEls.length})`;
      path.style.transition = `stroke-dashoffset ${duration}ms ease-in-out`;
      path.style.strokeDashoffset = '0';
    }, elapsed);
    elapsed += duration + 90;
  });

  setTimeout(() => {
    if (hintEl) hintEl.textContent = `획순 완료 (${pathEls.length}획) · 다시 클릭해 재생`;
  }, elapsed + 100);
}

export function resetStrokeStage({ glyphEl, stageEl, hintEl }) {
  if (stageEl) {
    stageEl.innerHTML = '';
    stageEl.classList.add('hidden');
  }
  if (glyphEl) {
    glyphEl.classList.remove('hidden');
  }
  if (hintEl) {
    hintEl.textContent = '클릭 시 획순 재생';
  }
}
