# 중계 서버 운영

코드는 `apps/relay`, 메시지 규격은 [contracts.md](plan/contracts.md)의 "바깥 봉투"에 있습니다.

| 환경 | Worker | 주소 | 배포 시점 |
|---|---|---|---|
| staging | `tethercat-relay-staging` | `wss://tethercat-relay-staging.bbaa3218.workers.dev` | `main`에 병합할 때 자동 |
| production | `tethercat-relay` | 아직 배포하지 않음 | GitHub Actions의 `Deploy relay`를 직접 실행하거나 `v*` 태그를 올릴 때 |

`wrangler.jsonc`에 계정 ID를 고정해 다른 계정의 로그인으로는 배포되지 않습니다. 직접 실행할 때는 `--profile default`를 붙입니다. `wrangler whoami`는 이 옵션을 받지 않고 현재 폴더에 묶인 프로필을 보여 줍니다. 이 저장소에는 묶인 프로필이 없어 `default`가 나옵니다.

아래 명령은 저장소 루트에서 `pnpm build`를 한 번 실행한 뒤 `apps/relay`에서 실행합니다.

## 새 환경 만들기

없는 Worker에는 비밀 값을 먼저 넣을 수 없어, 처음 한 번은 자동 배포 대신 이 명령을 씁니다. 등록 키를 만들어 `%USERPROFILE%\.tethercat\setup\relay-<환경>-registration-key.txt`에 저장하고 Worker에 넣으면서 배포합니다. 값은 출력하지 않습니다. **production은 이 명령을 먼저 실행해야 자동 배포가 됩니다.**

```powershell
pnpm run setup production
```

등록 키를 바꾸려면 파일을 지우고 다시 실행합니다. 이미 등록한 PC와 폰에는 영향이 없습니다.

## 동작 확인

등록 키 파일을 주면 PC와 폰을 새로 연결해 암호화된 메시지를 왕복하고 등록 정보를 지웁니다. `--idle 40`을 더하면 40초 쉰 뒤 같은 연결로 다시 왕복합니다.

```powershell
pnpm smoke https://tethercat-relay-staging.bbaa3218.workers.dev --key-file "$HOME\.tethercat\setup\relay-staging-registration-key.txt"
```

## 이전 버전으로 되돌리기

1. 되돌릴 버전 ID를 찾습니다.

```powershell
pnpm exec wrangler deployments list --env staging --profile default
```

2. 되돌립니다. 연결된 기기는 끊겼다가 자동으로 다시 연결됩니다.

```powershell
pnpm exec wrangler rollback <버전 ID> --env staging --profile default
```

3. `/health`의 `version`이 바뀌었는지 보고 위의 동작 확인을 실행합니다.

- 되돌린 뒤 `main`에 병합하면 다시 새 버전이 배포됩니다. 원인이 된 변경도 되돌립니다.
- Durable Object 클래스를 추가, 삭제, 이름 변경한 배포(`migrations`) 이전으로는 [되돌릴 수 없습니다](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/). 이런 변경은 다른 변경과 섞지 않고 따로 배포합니다.
- 되돌려도 저장된 데이터는 그대로입니다. 저장 형식을 바꿀 때는 이전 버전도 읽을 수 있게 합니다.

## 로그

`src/log.ts`에 정한 항목만 남습니다. 요청 주소와 헤더가 담기는 Cloudflare의 호출 로그는 꺼 두었습니다.

```powershell
pnpm exec wrangler tail --env staging --profile default
```

`wrangler tail`은 저장되는 로그와 달리 요청 주소와 접속 IP도 화면에 보여 줍니다. 출력을 파일로 남기지 않습니다.

