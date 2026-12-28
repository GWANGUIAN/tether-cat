# 랜딩 페이지 이미지 프롬프트

[S19](../plan/sessions/S19.md)의 랜딩 페이지에 쓸 이미지 6장입니다. S19를 시작하기 전에 만들면 가장 좋고, 없어도 기존 고양이 이미지로 개발할 수 있습니다.

폰 화면, 영상, 케이블, QR, 글자는 이미지로 만들지 않습니다. 실제 앱을 녹화하거나 코드로 그립니다.

## 만드는 방법

1. 모든 이미지에 `docs/icon-no-bg.png`와 `docs/images/generated/cat-hello.png`를 레퍼런스로 넣습니다.
2. **`landing-hero.png`를 먼저 만들고**, 나머지에는 이 이미지도 레퍼런스로 넣어 빛과 재질을 맞춥니다.
3. 결과를 `docs/images/generated/landing/`에 아래 파일 이름 그대로 저장합니다. 크기 조절과 WebP·AVIF 변환은 코드가 합니다.

| 순서 | 파일 | 크기 | 배경 | 사용 위치 | 우선순위 |
|---|---|---|---|---|---|
| 1 | `landing-hero.png` | 2048×2048 | 투명 | 첫 화면 | 높음 |
| 2 | `landing-approve.png` | 1536×1536 | 투명 | 안심: 승인 | 높음 |
| 3 | `landing-private.png` | 1536×1536 | 투명 | 안심: 암호화와 저장 | 높음 |
| 4 | `landing-tasks.png` | 1536×1536 | 투명 | 할 수 있는 일 | 보통 |
| 5 | `landing-goodbye.png` | 2048×1024 | 투명 | 마지막 시작하기 | 보통 |
| 6 | `landing-share.png` | 2400×1260 | 있음 | 링크 공유 이미지의 바탕 | 높음 |

투명 배경을 지원하지 않으면 단색 `#00FF00`으로 만들고 배경을 제거합니다. 원하는 크기를 고를 수 없으면 같은 비율의 가장 큰 크기로 만듭니다.

**확인할 점:** 얼굴 비율, **보는 사람 기준 오른쪽 귀만** 안쪽이 코랄색, 코랄색 목걸이와 방울, 꼬리는 하나인지 봅니다. 폰과 PC 화면에 글자나 로고가 없어야 합니다.

모든 프롬프트에 아래 제외 요소를 함께 넣습니다.

```text
text, letters, numbers, watermark, brand logo, app icons, user interface, blue outline, realistic fur, whiskers, extra limbs, extra tails, human hands, people, clutter, pickle, vegetable
```

## 1. landing-hero.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`

꼬리 끝은 이미지 **아래쪽 가운데**에서 잘려야 합니다. 그 아래로 이어지는 케이블을 코드로 그립니다.

```text
Using the reference images as the exact character design, create a premium hero illustration of the same cute 3D white cat mascot. The chubby full body sits in a relaxed, confident three-quarter pose, facing slightly to the viewer's left, smiling with small black dot eyes and a small rounded "w" mouth. One short round front paw rests on a simple rounded smartphone with a plain ice-blue (#93C5FD) blank screen. The inner ear on the viewer's right is coral-orange (#E07A5F), with a coral-orange collar and a round bell. One single smooth tail, shaped like a soft cable, turns cobalt blue (#2563EB) toward its end, curves downward and exits the image exactly at the bottom center. Smooth matte clay texture, soft even studio lighting with a gentle rim light, clean minimal shapes, high detail, entire head and ears inside the frame with generous margin, transparent background.
```

## 2. landing-approve.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`, `docs/images/generated/landing/landing-hero.png`

```text
Using the reference images as the exact character design and lighting style, create the same 3D white cat mascot carefully guarding an important envelope. The cat sits facing forward, holding one large plain off-white (#F8FAFC) envelope against its chest with one front paw, and raising the other paw in a calm "please wait" gesture. A simple round coral-orange (#E07A5F) seal without any symbol closes the envelope. Attentive, trustworthy expression, looking directly at the viewer. Same coral-orange inner ear on the viewer's right and collar with bell. Smooth matte clay texture, soft even studio lighting, minimal composition, centered, full body visible, transparent background.
```

## 3. landing-private.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`, `docs/images/generated/landing/landing-hero.png`

```text
Using the reference images as the exact character design and lighting style, create the same 3D white cat mascot curled protectively around a simple rounded desktop computer. The computer has a plain ice-blue (#93C5FD) blank screen, and one large simple rounded cobalt blue (#2563EB) padlock without a visible keyhole symbol leans against it. The cat's single cable-like tail wraps gently around the computer and the padlock. Calm, content expression with softly closed happy eyes. Same coral-orange inner ear on the viewer's right and collar with bell. Smooth matte clay texture, soft even studio lighting, compact balanced composition, centered, transparent background.
```

## 4. landing-tasks.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`, `docs/images/generated/landing/landing-hero.png`

```text
Using the reference images as the exact character design and lighting style, create the same 3D white cat mascot cheerfully juggling four simple rounded objects floating in a wide arc above its raised front paws: a cobalt blue (#2563EB) folder, an off-white (#F8FAFC) blank browser window shape, a coral-orange (#E07A5F) puzzle piece and an ice-blue (#93C5FD) round clock without numbers. All objects are plain, with no symbols or text. The objects are clearly separated from each other and from the cat. Playful, capable expression looking up at the objects. Same coral-orange inner ear on the viewer's right and collar with bell. Smooth matte clay texture, soft even studio lighting, centered, full body visible, transparent background.
```

## 5. landing-goodbye.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`, `docs/images/generated/landing/landing-hero.png`

폰 화면에서는 고양이 부분만 보이므로 고양이가 가운데 있어야 합니다.

```text
Using the reference images as the exact character design and lighting style, create a wide 2:1 illustration of the same 3D white cat mascot sitting in the center and waving one paw warmly at the viewer. On the far left stands a simple rounded desktop computer, and on the far right a simple rounded smartphone, both with plain ice-blue (#93C5FD) blank screens. One continuous smooth cobalt blue (#2563EB) cable runs along the bottom from the computer, passes behind the cat and reaches the smartphone. Wide empty space between the cat and each device. Joyful, welcoming expression. Same coral-orange inner ear on the viewer's right and collar with bell. Smooth matte clay texture, soft even studio lighting, minimal composition, transparent background.
```

## 6. landing-share.png

- **레퍼런스:** `docs/icon-no-bg.png`, `docs/images/generated/cat-hello.png`, `docs/images/generated/landing/landing-hero.png`

왼쪽 절반에는 언어별 이름과 소개를 코드로 얹으므로 비어 있어야 합니다.

```text
Using the reference images as the exact character design and lighting style, create a wide 1.91:1 banner. The background is a smooth, solid cobalt blue (#2563EB) with a very subtle lighter glow behind the cat. The same 3D white cat mascot sits on the right side, fully visible, smiling at the viewer and holding a simple rounded smartphone with a plain ice-blue (#93C5FD) blank screen. Its single cable-like tail extends in one gentle ice-blue (#93C5FD) curve along the bottom toward the left edge. The entire left half stays clean and empty for text. Same coral-orange inner ear on the viewer's right and collar with bell. Smooth matte clay texture, soft even studio lighting, minimal, high contrast.
```
