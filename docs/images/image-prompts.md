# 추가 이미지 프롬프트

이미지 12장이 필요합니다. 없어도 개발은 기존 고양이로 진행할 수 있습니다.

## 만드는 방법

1. **`cat-hello.png`를 먼저 만듭니다.** 앞발과 꼬리가 처음 나오므로 나머지의 기준이 됩니다.
2. 나머지는 `docs/icon-no-bg.png`와 완성한 `cat-hello.png`를 함께 레퍼런스로 넣습니다.
3. 결과를 `docs/images/generated/`에 아래 파일 이름 그대로 저장합니다. 변환과 크기 조절은 코드가 합니다.

| 공통 사양 | 값 |
|---|---|
| 크기 | 1024×1024 PNG |
| 배경 | 투명. 지원하지 않으면 단색 `#00FF00`으로 만들고 배경 제거 |
| 여백 | 사방 약 10% |
| 확인할 점 | 얼굴 비율, **보는 사람 기준 오른쪽 귀만** 안쪽이 코랄색, 코랄색 목걸이와 방울, 눈과 입 모양이 기준과 같은지 |

모든 프롬프트에 아래 제외 요소를 함께 넣습니다.

```text
text, letters, numbers, watermark, logo, background scenery, floor, cast shadow on ground, blue outline, realistic fur, whiskers, extra limbs, extra tails, human hands, clutter, pickle, vegetable
```

## 목록

| 순서 | 파일 | 사용 위치 | 우선순위 |
|---|---|---|---|
| 1 | `cat-hello.png` | 최초 설정, 폰 연결 첫 화면 | 높음 |
| 2 | `cat-thinking.png` | 답변 준비 중 | 높음 |
| 3 | `cat-working.png` | 작업 중 | 높음 |
| 4 | `cat-waiting.png` | 승인·입력 대기 | 높음 |
| 5 | `cat-done.png` | 작업 완료 | 높음 |
| 6 | `cat-error.png` | 작업 실패, 오류 화면 | 높음 |
| 7 | `cat-sleeping.png` | PC 오프라인 | 높음 |
| 8 | `cat-connect.png` | 페어링 진행·완료 | 보통 |
| 9 | `cat-empty-chat.png` | 채팅방이 없을 때 | 보통 |
| 10 | `cat-folder.png` | 폴더 등록과 빈 화면 | 보통 |
| 11 | `cat-connectors.png` | 연동 안내와 빈 화면 | 보통 |
| 12 | `cat-notification.png` | 알림 권한 안내 | 보통 |

2~7번은 채팅 화면 위쪽에서 40px 정도로도 표시됩니다. 작은 소품보다 표정과 전체 윤곽으로 구분되어야 합니다.

## 1. cat-hello.png

- **레퍼런스:** `docs/icon-no-bg.png`

```text
Using the reference image as the exact character design, create the same cute 3D white cat mascot, now showing a small chubby full body. Keep the same wide round head, small black dot eyes, small rounded "w" mouth, the inner ear on the viewer's right colored coral-orange (#E07A5F), and the coral-orange collar with a round bell. Add two short round front paws and one smooth, simple curved tail that resembles a soft cable with a rounded tip. The cat sits facing forward and raises one paw in a friendly wave. Smooth matte clay texture, soft even studio lighting, clean minimal shapes, centered, full body visible, transparent background.
```

## 2. cat-thinking.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot thinking. Head and upper body only, head tilted slightly, eyes looking up to one side, one short round paw touching the chin. Three small ice-blue (#93C5FD) spheres float in a gentle arc above the head. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, clear silhouette readable at very small size, centered, transparent background.
```

## 3. cat-working.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot working with focus. Head and upper body, leaning slightly forward with both short round paws tapping on one small simple rounded cobalt blue (#2563EB) keyboard block without any symbols. Determined, happy expression. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, clear silhouette readable at very small size, centered, transparent background.
```

## 4. cat-waiting.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot politely asking for the viewer's confirmation. Head and upper body facing forward, eyes looking directly at the viewer, one short round paw raised high as if asking a question. One simple coral-orange (#E07A5F) sphere floats beside the raised paw as an attention marker. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, clear silhouette readable at very small size, centered, transparent background.
```

## 5. cat-done.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot celebrating a finished task. Head and upper body, eyes closed in two happy upward curves, both short round paws raised. A few tiny cobalt blue (#2563EB) and coral-orange (#E07A5F) round confetti dots around the head. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, clear silhouette readable at very small size, centered, transparent background.
```

## 6. cat-error.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot looking apologetic after a small mistake. Head and upper body, both ears slightly lowered, a small worried mouth, both short round paws held together in front. One small ice-blue (#93C5FD) sweat drop beside the forehead. Gentle and cute, not crying or scared. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, clear silhouette readable at very small size, centered, transparent background.
```

## 7. cat-sleeping.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot sleeping peacefully. The body is curled into a simple round loaf shape, chin resting on the front paws, eyes closed in two gentle downward curves, cable-like tail wrapped around the body. One small ice-blue (#93C5FD) sleep bubble near the nose. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, clear silhouette readable at very small size, centered, transparent background.
```

## 8. cat-connect.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot sitting between a small simple rounded computer monitor on the left and a small simple rounded smartphone on the right. A single smooth cobalt blue (#2563EB) cable connects the two devices, passing through the cat's front paws. Both screens are plain ice-blue (#93C5FD) with no icons or text. Happy, proud expression. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, minimal and balanced composition, centered, transparent background.
```

## 9. cat-empty-chat.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot sitting and hugging one large blank rounded speech bubble in light blue (#DBEAFE). The cat peeks over the top of the bubble with a curious, welcoming expression. The bubble is completely empty. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, minimal composition, centered, transparent background.
```

## 10. cat-folder.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot sitting inside one open rounded cobalt blue (#2563EB) folder, with only the head and two front paws visible over the front edge. Two plain blank off-white (#F8FAFC) sheets stick out behind the cat. Playful expression. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, minimal composition, centered, transparent background.
```

## 11. cat-connectors.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot sitting and joining two large simple rounded puzzle pieces with its front paws, one cobalt blue (#2563EB) and one coral-orange (#E07A5F). The pieces are plain with no symbols or logos. Focused and cheerful expression. Same coral-orange ear and collar with bell. Smooth matte clay texture, soft even studio lighting, minimal composition, centered, transparent background.
```

## 12. cat-notification.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

```text
Using the reference images as the exact character design, create the same 3D white cat mascot sitting and gently ringing one large simple rounded cobalt blue (#2563EB) bell with one front paw. Two short ice-blue (#93C5FD) curved lines beside the bell suggest a soft sound. Bright, attentive expression. Same coral-orange ear and collar with round bell. Smooth matte clay texture, soft even studio lighting, minimal composition, centered, transparent background.
```

## 만들지 않아도 되는 이미지

앱 아이콘, 스플래시, 트레이 아이콘, 알림용 단색 아이콘은 S02에서 기존 이미지를 바탕으로 만듭니다. 메뉴 아이콘은 아이콘 라이브러리를, 연동 서비스의 로고는 S13과 S14에서 각 서비스의 공식 자료를 사용합니다.
