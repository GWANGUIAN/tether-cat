# 중계 서버 운영

코드는 `apps/relay`, 메시지 규격은 [contracts.md](plan/contracts.md)의 "바깥 봉투"에 있습니다.

| 환경 | Worker | 주소 | 배포 시점 |
|---|---|---|---|
| staging | `tethercat-relay-staging` | `wss://tethercat-relay-staging.bbaa3218.workers.dev` | `main`에 병합할 때 자동 |
| production | `tethercat-relay` | `wss://relay.tethercat.app` (아직 배포하지 않음) | `v*` 태그를 올릴 때([앱 배포](#앱-배포)). 급하면 GitHub Actions의 `Deploy relay`를 직접 실행 |

production은 `workers.dev` 주소를 끄고 `relay.tethercat.app`만 씁니다. PC 앱과 폰 앱의 기본 주소도 이 주소입니다. 이미 설정한 PC는 저장된 주소를 그대로 쓰므로, 옮길 때는 아래 "기기를 새 주소로 옮기기"를 따릅니다.

`wrangler.jsonc`에 계정 ID를 고정해 다른 계정의 로그인으로는 배포되지 않습니다. 직접 실행할 때는 `--profile default`를 붙입니다. `wrangler whoami`는 이 옵션을 받지 않고 현재 폴더에 묶인 프로필을 보여 줍니다. 이 저장소에는 묶인 프로필이 없어 `default`가 나옵니다.

아래 명령은 저장소 루트에서 `pnpm build`를 한 번 실행한 뒤 `apps/relay`에서 실행합니다.

## 새 환경 만들기

없는 Worker에는 비밀 값을 먼저 넣을 수 없어, 처음 한 번은 자동 배포 대신 이 명령을 씁니다. 등록 키와 웹 푸시 키를 만들어 `%USERPROFILE%\.tethercat\setup\`의 `relay-<환경>-registration-key.txt`와 `relay-<환경>-vapid-key.json`에 저장하고, 같은 폴더의 `firebase-service-account.json`과 함께 Worker에 넣으면서 배포합니다. 값은 출력하지 않습니다. **production은 이 명령을 먼저 실행해야 자동 배포가 됩니다.**

```powershell
pnpm run setup production
```

등록 키를 바꾸려면 파일을 지우고 다시 실행합니다. 이미 등록한 PC와 폰에는 영향이 없습니다. 웹 푸시 키를 바꾸면 아이폰은 앱을 다시 열 때까지 알림을 받지 못합니다.

설치 파일을 두는 R2 버킷도 배포하기 전에 있어야 합니다. **공개 주소(`r2.dev`)나 도메인을 연결하지 않습니다.** 누구나 설치 파일을 받을 수 있게 됩니다.

```powershell
pnpm exec wrangler r2 bucket create tethercat-releases --profile default
```

| 환경 | 버킷 |
|---|---|
| staging | `tethercat-releases-staging` (2026-12-29에 만듦) |
| production | `tethercat-releases` (아직 만들지 않음) |

**S15 이전에 만든 환경도 이 명령을 한 번 더 실행해야 합니다.** 푸시의 비밀 값(`FCM_SERVICE_ACCOUNT`, `VAPID_PRIVATE_KEY`)이 없으면 자동 배포가 실패합니다.

## 동작 확인

등록 키 파일을 주면 PC와 폰을 새로 연결해 암호화된 메시지를 왕복하고 등록 정보를 지웁니다. `--idle 40`을 더하면 40초 쉰 뒤 같은 연결로 다시 왕복합니다.

```powershell
pnpm smoke https://tethercat-relay-staging.bbaa3218.workers.dev --key-file "$HOME\.tethercat\setup\relay-staging-registration-key.txt"
```

## 기기를 새 주소로 옮기기

**PC 앱에서 중계 주소를 바꾸면 연결된 폰을 모두 잊습니다.** 대화는 PC에 남고 폰은 다시 받습니다. 한 번에 최종 주소로 옮깁니다.

1. production 중계 서버를 처음 배포합니다. 위의 "새 환경 만들기"의 `pnpm run setup production`입니다.
2. `https://relay.tethercat.app`으로 "동작 확인"을 실행합니다. 등록 키 파일은 `relay-production-registration-key.txt`입니다.
3. 폰에 아직 보내지 못한 메시지가 없는지 확인합니다. 연결을 지우면 함께 지워집니다.
4. PC 앱의 중계 서버 설정에서 주소를 `wss://relay.tethercat.app`으로 바꾸고 production 등록 키를 입력합니다.
5. 각 폰의 설정에서 "이 폰에서 연결 지우기"를 누르고, PC 앱의 기기 추가 화면의 QR로 다시 연결합니다.
6. 폰에서 이전 대화가 보이고 새 지시에 답이 오는지 확인합니다.

staging은 그대로 두고 시험에만 씁니다.

## 아이폰 웹 앱과 설치 안내 화면

| 환경 | 웹 앱 | 설치 안내 | 배포 시점 |
|---|---|---|---|
| staging | `https://tethercat-app-staging.bbaa3218.workers.dev` | `https://tethercat-site-staging.bbaa3218.workers.dev` | `main`에 병합할 때 자동 |
| production | `https://app.tethercat.app` | `https://tethercat.app` | `v*` 태그를 올릴 때. 급하면 GitHub Actions의 `Deploy web`을 직접 실행 |

서버 코드 없이 빌드한 파일만 올립니다. 비밀 값이 필요 없어 "새 환경 만들기"는 없습니다. 직접 배포할 때는 저장소 루트에서 `pnpm build`를 한 뒤 실행합니다.

```powershell
pnpm --filter @tethercat/mobile release:staging --profile default
pnpm --filter @tethercat/site release:staging --profile default
```

배포한 파일이 빌드한 것과 같은지, 헤더와 manifest가 맞는지 확인합니다. 자동 배포는 이 확인까지 실행합니다.

```powershell
pnpm smoke:web --app https://tethercat-app-staging.bbaa3218.workers.dev/ --site https://tethercat-site-staging.bbaa3218.workers.dev/
```

되돌릴 때는 아래와 같은 명령을 각 앱의 폴더(`apps/mobile`, `apps/site`)에서 실행합니다. 아이폰은 새 버전을 받아 두었다가 쉬고 있을 때 바꾸므로, 되돌린 버전도 다음에 앱을 열 때 적용됩니다.

## 앱 배포

PC 앱과 폰 앱은 버전이 같고 함께 배포합니다. 처음 배포하기 전에 [직접 할 일](plan/manual-tasks.md#배포-s18-전)의 키 백업과 등록을 마칩니다.

1. `apps/desktop/package.json`과 `apps/mobile/package.json`의 버전을 함께 올리고, [CHANGELOG.md](../CHANGELOG.md)에 바뀐 점을 적어 `main`에 병합합니다.
2. 연습하려면 GitHub Actions에서 `Release`를 직접 실행합니다. staging에 같은 과정으로 배포하고 알립니다.
3. 병합한 커밋에 `v1.0.0` 같은 태그를 만들어 올립니다. production에 배포됩니다.

`Release`는 검사, 앱 빌드와 R2 업로드, 중계 서버, 웹 화면, 발표 순서로 실행합니다. **실패하면 앱에는 새 버전이 보이지 않습니다.** 원인을 고친 뒤 실패한 작업만 다시 실행하거나, 코드를 고쳤으면 버전을 올려 새 태그를 만듭니다. 이미 알린 버전은 다시 올릴 수 없습니다. 최근 3개 버전만 남습니다.

## 앱을 이전 버전으로 되돌리기

앱은 더 높은 버전만 받습니다. 문제가 있으면 **고친 코드를 더 높은 버전으로 배포하는 것**이 가장 안전합니다. 급하면 아래 순서로 이전 설치 파일을 씁니다.

1. 이전 설치 파일을 받습니다. `apps/relay`에서 실행합니다.

```powershell
pnpm exec wrangler r2 object get tethercat-releases/releases/1.0.0/TetherCat-Setup-1.0.0.exe --file "$HOME\Downloads\TetherCat-Setup-1.0.0.exe" --remote --profile default
```

2. PC 앱을 트레이 메뉴에서 종료하고, `%USERPROFILE%\.tethercat\tethercat.db`와 이름이 같은 `-wal`, `-shm` 파일을 다른 폴더로 옮깁니다.
3. `%USERPROFILE%\.tethercat\backups`에서 업데이트 직전에 만든 파일을 `tethercat.db`라는 이름으로 복사합니다. 새 버전이 쓴 DB는 이전 버전이 열지 않습니다. 업데이트한 뒤의 대화는 옮긴 파일에만 남습니다.
4. 받은 설치 파일을 실행합니다.

폰은 안드로이드가 낮은 버전의 설치를 막습니다. 앱을 지우고 이전 APK를 설치한 뒤 다시 연결합니다. 대화는 PC에서 다시 받지만 보내지 못한 메시지는 사라집니다.

## 서버를 이전 버전으로 되돌리기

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
