/**
 * 지원 기기의 아이콘입니다. 기기의 모양으로 구분하고, 화면에서 테더캣이 고개를 내밉니다.
 * 색은 `landing.css`의 `.device-icon`에 있습니다. 옆에 기기 이름이 있어 화면 낭독기는 읽지 않습니다.
 */
interface Shape {
  width: number;
  /** 화면입니다. 고양이는 이 안에서만 보입니다. */
  screen: { x: number; y: number; width: number; height: number; rx: number };
  cat: { x: number; y: number; scale: number };
  /** 화면 위에 그리는 카메라와 받침대입니다. */
  details: string;
}

const HEIGHT = 64;

const shapes: Record<string, Shape> = {
  windows: {
    width: 76,
    screen: { x: 2, y: 4, width: 72, height: 46, rx: 7 },
    cat: { x: 38, y: 36, scale: 1.25 },
    details: '<path class="line" d="M38 50v10M25 61h26"/>',
  },
  macos: {
    width: 84,
    screen: { x: 11, y: 8, width: 62, height: 43, rx: 6 },
    cat: { x: 42, y: 38, scale: 1.15 },
    details:
      '<path class="body" d="M35 8h14v2.5a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3z"/><path class="line base" d="M2 53h80v2a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6z"/>',
  },
  android: {
    width: 38,
    screen: { x: 2, y: 2, width: 34, height: 60, rx: 6 },
    cat: { x: 19, y: 46, scale: 0.95 },
    details: '<circle class="body" cx="19" cy="9.5" r="2.4"/>',
  },
  ios: {
    width: 38,
    screen: { x: 2, y: 2, width: 34, height: 60, rx: 10 },
    cat: { x: 19, y: 46, scale: 0.95 },
    details: '<rect class="body" x="12.5" y="7" width="13" height="4.6" rx="2.3"/>',
  },
};

const cat =
  '<path class="fur" d="M-14 30V3C-14-4-13-11-11-12-9-13-6-9-4-7H4C6-9 9-13 11-12 13-11 14-4 14 3V30z"/>' +
  '<path class="ear" d="M6.8-7.2C8.2-9 9.6-10.2 10.3-9.8 11.2-9.2 11.8-6 12-3.2 10.6-5 8.8-6.4 6.8-7.2z"/>' +
  '<circle class="face" cx="-5.6" cy="1.5" r="1.7"/><circle class="face" cx="5.6" cy="1.5" r="1.7"/>' +
  '<path class="mouth" d="M-3 4.2Q-1.5 6.4 0 4.2 1.5 6.4 3 4.2"/>';

export function deviceIcon(id: string): string {
  const shape = shapes[id];
  if (!shape) throw new Error('Missing device icon: ' + id);
  const { x, y, width, height, rx } = shape.screen;
  const screen = `x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}"`;
  const clip = 'screen-' + id;
  return `<svg class="device-icon" aria-hidden="true" width="${shape.width}" height="${HEIGHT}" viewBox="0 0 ${shape.width} ${HEIGHT}"><clipPath id="${clip}"><rect ${screen}/></clipPath><rect class="screen" ${screen}/><g clip-path="url(#${clip})"><g transform="translate(${shape.cat.x} ${shape.cat.y}) scale(${shape.cat.scale})">${cat}</g></g><rect class="line" ${screen}/>${shape.details}</svg>`;
}
