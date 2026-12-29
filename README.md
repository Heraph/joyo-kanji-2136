# 상용한자 2136 마스터 (오프라인 PWA)

외부 서버·계정·유료 API 없이 브라우저 로컬 저장소(`IndexedDB` / `localStorage`)만으로 동작하는 일본어 상용한자(2,136자) 암기 퀴즈 게임입니다.

## 폴더 구조

```text
C:\Jpn Learning\
├── index.html                    # 앱 셸 (홈 / 퀴즈 / 오답노트 / 도감 / 정보)
├── manifest.webmanifest          # PWA 매니페스트
├── sw.js                         # 오프라인 캐시 서비스 워커
├── assets/
│   ├── icon-192.svg
│   └── icon-512.svg
├── css/
│   └── styles.css                # 다크 테마 반응형 UI 및 8단계 도감 색상
├── js/
│   ├── config.js                 # 2,136자, 90일, 하루 24자, SRS 및 색상 규칙
│   ├── db.js                     # IndexedDB + localStorage 저장소 래퍼
│   ├── audio.js                  # Web Audio API 효과음 + Web Speech API 일본어 TTS
│   ├── strokes.js                # KanjiVG 호환 SVG 획순 애니메이션 렌더러
│   ├── srs.js                    # SRS 복습 큐, 연속 정답 완료, 회차 초기화
│   ├── ui.js                     # 홈·오답노트·도감 렌더링 및 정답 이펙트
│   └── app.js                    # 진입점, 퀴즈 루프, PWA 설치, AI 상태 요약 노출
├── data/
│   └── kanji_sample.json         # 즉시 플레이 가능한 샘플 데이터 40자
└── scripts/
    └── build_kanji_data.py       # KANJIDIC2 + KanjiVG 정제용 Python 스크립트
```

## 로컬 실행 방법

ES Modules와 Service Worker가 정상 동작하려면 `file://` 직접 열기 대신 로컬 HTTP 서버로 실행해야 합니다.

### 방법 1: VS Code / Cursor Live Server
1. `C:\Jpn Learning` 폴더를 VS Code 또는 Cursor로 엽니다.
2. `index.html`에서 우클릭 → **Open with Live Server** 선택.

### 방법 2: Python 내장 서버
```powershell
cd "C:\Jpn Learning"
python -m http.server 8080
```
브라우저에서 `http://localhost:8080` 접속.

## 2,136자 전체 데이터 파이프라인

현재는 즉시 플레이를 위해 `data/kanji_sample.json` (40자)이 연결되어 있습니다.
전체 상용한자 데이터를 구축할 때는 다음 절차를 따릅니다.

1. 오픈 데이터 다운로드:
   - **KANJIDIC2** XML(`.xml.gz`) — EDRDG (CC BY-SA 3.0 / 4.0)
   - **KanjiVG** SVG ZIP — Ulrich Apel (CC BY-SA 3.0)
2. 정제 스크립트 실행:
   ```powershell
   python scripts/build_kanji_data.py `
     --kanjidic2 ./raw/kanjidic2.xml.gz `
     --kanjivg ./raw/kanjivg.zip `
     --korean-map ./raw/kanji_ko_meanings.json `
     --output ./data/kanji_full.json
   ```
3. `js/config.js`의 `DATA_URL`을 `'./data/kanji_full.json'`으로 변경하고 `sw.js`의 `APP_SHELL` 목록과 `CACHE_NAME` 버전을 업데이트합니다.

## AI 에이전트 연동 상태 요약

앱 진입 및 학습 진행 시 다음 두 곳에 오늘의 할당량과 진행 요약 JSON이 자동 저장됩니다.
- `localStorage.getItem("joyo_kanji_agent_summary")`
- `window.__KANJI_APP_STATUS__`

홈 화면의 **JSON 복사** 버튼으로도 바로 확인할 수 있습니다.

## 무료 배포 및 모바일 앱 확장

- **무료 정적 호스팅**: 별도 빌드 과정 없이 폴더 전체를 **GitHub Pages**, **Cloudflare Pages**, 또는 **Netlify**에 올리면 즉시 HTTPS PWA로 설치 가능합니다.
- **모바일 래핑 확장**:
  - Android: **TWA (Bubblewrap)** 또는 **Capacitor**로 웹 루트를 감싸 APK/AAB 생성.
  - iOS: **Capacitor**로 오프라인 번들 앱화.

## 출처 표기 및 라이선스

- **KANJIDIC2**: Electronic Dictionary Research and Development Group (EDRDG), CC BY-SA 3.0 / 4.0
- **KanjiVG**: Ulrich Apel 및 기여자, CC BY-SA 3.0
- 앱 내 **정보** 탭에도 동일한 출처 표기 및 라이선스 안내가 포함되어 있습니다.
