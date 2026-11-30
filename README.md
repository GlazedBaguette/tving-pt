# NO THINK-ING, ON TV-ING — 티빙 PT

광고기획론 티빙 PT를 웹에서 바로 발표할 수 있게 만든 프레젠테이션입니다.

**발표 링크:** https://glazedbaguette.github.io/tving-pt/

## 발표할 때

| 키 | 동작 |
|---|---|
| → / 스페이스 / 클릭 | 다음 (클릭 단계 포함) |
| ← | 이전 |
| F | 전체 화면 |
| S | 발표자 화면 (새 창: 현재·다음 슬라이드, 노트, 타이머. 두 창이 자동으로 같이 넘어감) |
| N | 발표자 노트 켜기/끄기 |
| O / Esc | 전체 슬라이드 보기 |
| B | 화면 가리기 |
| 숫자 + Enter | 해당 슬라이드로 이동 |

특정 슬라이드 바로 열기: `.../tving-pt/#7`

## 구조

- `src/slides/*.html` — 슬라이드 21장 원본 (1920×1080), 발표자 노트는 각 슬라이드의 `<aside>`
- `src/deck.json` — 슬라이드 순서와 챕터
- `docs/deck.css` — 슬라이드 공통 스타일
- `docs/engine.js`, `docs/engine.css` — 발표 기능
- `node build.js` — `src/`를 합쳐 `docs/index.html` 생성 (GitHub Pages가 `docs/`를 배포)
