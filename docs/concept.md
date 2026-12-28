# TetherCat (테더캣) 브랜드 및 앱 콘셉트

## 1. 앱 개요
* **앱 이름:** TetherCat (한글: 테더캣)
* **슬로건:** *"내 PC, Claude, 안드로이드 폰을 하나로 묶는 나만의 고양이 허브"*
* **핵심 가치:** **Tether**(묶다/연결하다) + **Cat**(민첩하고 영리한 동반자). 복잡한 기기 연동과 AI 제어 과정을 친근하고 단순한 인터페이스로 해결하는 개인용 브리지 앱.
* **연동 구성:**
  1. 개인 로컬 PC (로컬 에이전트 / 작업 실행)
  2. Claude Pro (추론 및 대화 엔진)
  3. 안드로이드 폰 (모바일 컨트롤러 및 알림 수신)

---

## 2. 컬러 팔레트 (Color System)
고양이 마스코트의 귀여움과 로컬 네트워크/AI의 신뢰감을 동시에 잡는 컬러 조합입니다.

| 역할 | 컬러명 | HEX 코드 | 용도 |
| :--- | :--- | :--- | :--- |
| **메인 (Primary)** | 코발트 블루 (Cobalt Blue) | `#2563EB` | 앱 아이콘 배경, 주요 버튼, 연결 활성 상태 |
| **서브 (Accent)** | 테라코타 코랄 (Terracotta Coral) | `#E07A5F` | Claude AI 포인트, 알림 배지, 고양이 귀/목줄 포인트 |
| **배경 (Surface)** | 오프화이트 (Off-White) | `#F8FAFC` | 라이트 모드 배경, 카드 UI, 아이콘 캐릭터 베이스 |
| **다크 (Neutral)** | 딥 슬레이트 (Deep Slate) | `#1E293B` | 다크 모드 배경, 텍스트, 윤곽선 |
| **보조 (Glow)** | 아이스 스카이 (Ice Sky) | `#93C5FD` | 동기화/핑(Ping) 애니메이션, 은은한 하이라이트 |

---

## 3. 캐릭터 콘셉트
* **외형:** 군더더기 없는 둥근 실루엣의 하얀(또는 딥 슬레이트) 미니멀 고양이.
* **시그니처 포인트:**
  * 한쪽 귀 또는 목걸이(벨)에 **테라코타 코랄(`#E07A5F`)** 포인트 적용.
  * 기기 연결을 상징하는 **단순한 곡선형 꼬리(케이블 모티프)** 또는 작은 둥근 노드(점).
* **성격:** 조용히 책상 위를 지키다 신호가 오면 재빠르게 PC와 폰 사이를 오가는 똑똑한 심부름 고양이.

---

## 4. 단순화한 앱 아이콘 생성 프롬프트

복잡한 배경 요소(노트북, 폰, 아이콘 등)를 모두 덜어내고, **작은 안드로이드 홈 화면 크기에서도 한눈에 들어오도록** 단순화한 프롬프트입니다.

### A. 미니멀 플랫 벡터 (가장 깔끔한 추천안)
```text
Minimalist flat vector app icon for "TetherCat". A simple cute round white cat head silhouette with a tiny coral-orange (#E07A5F) ear accent and a sleek curved tail forming a connection loop. Centered on a solid cobalt blue (#2563EB) rounded squircle background. Clean geometric shapes, bold simplicity, high legibility at small icon sizes, no gradients, no clutter, no text, no letters, no watermark.
```

### B. 심플 3D 클레이 스타일 (귀엽고 입체적인 느낌)
```text
Simple cute 3D app icon of a minimalist chubby white cat face with tiny dot eyes and a small coral-orange (#E07A5F) collar dot. Smooth matte clay texture, solid cobalt blue (#2563EB) rounded square background, soft even studio lighting, extremely clean and uncluttered composition, modern mobile app icon style, centered, no text, no extra objects.
```

### C. 제외할 요소 (Negative Prompt)
```text
text, letters, watermark, laptop, smartphone, multiple icons, complex background, realistic fur, pickle, vegetable, cluttered details
```