# 0001. 모노레포와 의존 규칙

- **상태:** 채택 (2026-12-28, S01)

## 결정

| 용도 | 선택 | 이유 |
|---|---|---|
| 패키지 관리 | pnpm workspace, `catalog` | `package.json`에 적지 않은 패키지는 import할 수 없음. 공통 버전을 한곳에서 관리 |
| 작업 실행 | Turborepo | 바뀐 패키지만 실행하고 결과를 캐시 |
| 언어 | TypeScript 7 | PoC와 같은 주 버전 |
| lint | oxlint + `oxlint-tsgolint` | 타입을 이해하는 규칙이 TypeScript 7에서 동작. `typescript-eslint` 8.77은 6.1 미만만 지원 |
| 형식 | Prettier | 문서의 표는 손으로 맞추므로 `*.md`는 제외 |
| 테스트 | Vitest | |
| 의존 방향 | dependency-cruiser | 18.9가 TypeScript 7.1 이상을 지원. 패키지, 앱, 기능 폴더의 규칙을 파일 하나에서 관리 |

Node는 `.node-version`, pnpm은 `packageManager`로 고정합니다.

## 의존 규칙

규칙은 [`.dependency-cruiser.mjs`](../../.dependency-cruiser.mjs)에 있고 `pnpm check:deps`가 저장소 전체를 검사합니다. `link`, `ui`, 앱처럼 아직 없는 대상의 규칙도 미리 넣고 가짜 파일로 시험했습니다.

- 타입만 가져오는 `import type`도 의존으로 봅니다.
- 다른 패키지는 상대 경로가 아니라 `@tethercat/*` 이름으로 import합니다.
- 금지할 플랫폼 라이브러리가 늘어나면 `core-has-no-platform-deps`에 추가합니다.

## 패키지를 추가할 때

`packages/protocol`의 `package.json`과 `tsconfig` 두 개를 본떠 만듭니다. `exports`는 빌드 결과(`dist`)를 가리키되, `@tethercat/source` 조건으로 소스 위치도 적습니다. 의존 검사는 이 조건을 써서 빌드하지 않고도 패키지 사이를 따라갑니다.

## 조심할 점

만드는 동안 검사가 **실행되지 않거나 실패를 숨기고도 성공으로 끝나는** 경우가 있었습니다. 검사 명령을 바꾸면 일부러 규칙을 어겨 종료 코드까지 확인합니다.

- `pnpm run --parallel "/^check:/"`는 루트 스크립트를 건너뛰고 성공으로 끝납니다.
- `pnpm run --no-bail "/^check:/"`는 스크립트가 실패해도 성공으로 끝납니다. 그래서 `&&`로 잇습니다.
- dependency-cruiser에 glob을 넘기면 `node_modules` 링크를 끝없이 따라갈 수 있어 폴더(`.`)를 넘깁니다.
- 저장소 전체 검사를 `--affected` 대상에 넣으면 건너뛸 수 있어 Turborepo 밖에서 항상 실행합니다.
