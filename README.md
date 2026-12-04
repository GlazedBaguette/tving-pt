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
| E | 대본 편집 |
| 숫자 + Enter | 해당 슬라이드로 이동 |

특정 슬라이드 바로 열기: `.../tving-pt/#7`

## 대본 고치기

사이트에서 바로 고칠 수 있습니다. 화면 오른쪽 아래 연필 버튼이나 **E** 키로 편집 화면을 열고, 슬라이드별 칸에 고쳐 쓰면 됩니다.

- 고친 내용은 그 브라우저에 바로 자동 저장되고, 노트(N)와 발표자 화면(S)에 바로 반영됩니다. 발표자 화면의 노트 옆 **편집** 버튼으로도 고칠 수 있습니다.
- 예상 시간은 글자 수로 다시 계산됩니다 (초당 약 5음절, `(클릭)` 같은 괄호 메모는 읽지 않는 것으로 계산).
- 다른 컴퓨터에서도 보이게 하려면 **GitHub에 저장**을 누릅니다. 처음 한 번 GitHub 토큰이 필요합니다:
  1. https://github.com/settings/personal-access-tokens/new 에서 Fine-grained 토큰 생성
  2. Repository access: **Only select repositories → tving-pt**
  3. Permissions → Repository permissions → **Contents: Read and write**
  4. 만든 토큰을 편집 화면에 붙여 넣기 (그 브라우저에만 보관되고 GitHub 외에는 보내지 않음. 공용 PC에서는 "기억"을 끄세요)
- 저장하면 `docs/notes.json`이 커밋되고, 1분 정도 뒤 사이트에 반영됩니다. 이 브라우저에서 고친 장만 덮어쓰므로 다른 곳에서 고친 내용은 지워지지 않습니다.
- **텍스트로 내보내기**로 대본 전체를 .txt로 받을 수 있습니다.

## 구조

- `docs/notes.json` — 발표자 노트(대본) 원본. 웹 편집기가 여기에 저장합니다
- `src/slides/*.html` — 슬라이드 21장 원본 (1920×1080). `<aside>` 노트는 빌드 때 notes.json에서 채워짐
- `src/deck.json` — 슬라이드 순서와 챕터
- `docs/deck.css` — 슬라이드 공통 스타일
- `docs/engine.js`, `docs/engine.css` — 발표 기능
- `node build.js` — `src/`를 합쳐 `docs/index.html` 생성 (GitHub Pages가 `docs/`를 배포)
