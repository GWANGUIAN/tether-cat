/**
 * docs/의 원본 고양이로 앱에서 쓸 이미지를 만듭니다. 원본은 읽기만 합니다.
 *
 *   pnpm --filter @tethercat/ui assets
 */
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const docs = path.join(root, 'docs');
const out = path.join(root, 'packages/ui/assets');

const COBALT = { top: '#3f74ff', bottom: '#2a5ffa' };
const POSE_SIZES = [96, 256, 640];

interface Raw {
  data: Buffer;
  width: number;
  height: number;
}

type Input = Buffer | string;

type Rgba = [red: number, green: number, blue: number, alpha: number];

/** `index`번째 픽셀의 색입니다. */
const pixel = (data: Buffer, index: number): Rgba => [
  data.readUInt8(index * 4),
  data.readUInt8(index * 4 + 1),
  data.readUInt8(index * 4 + 2),
  data.readUInt8(index * 4 + 3),
];

const alphaAt = (data: Buffer, index: number): number => data.readUInt8(index * 4 + 3);

async function readRaw(input: Input): Promise<Raw> {
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const toSharp = ({ data, width, height }: Raw) =>
  sharp(data, { raw: { width, height, channels: 4 } });

/**
 * 조건에 맞는 픽셀에서 시작해 `reach` 픽셀 안의 모든 픽셀에 가장 가까운 시작점과 거리를 구합니다.
 */
function nearest({ width, height }: Raw, isSource: (index: number) => boolean, reach: number) {
  const source = new Int32Array(width * height).fill(-1);
  const distance = new Uint16Array(width * height).fill(0xffff);
  let frontier: number[] = [];
  for (let i = 0; i < source.length; i++) {
    if (!isSource(i)) continue;
    source[i] = i;
    distance[i] = 0;
    frontier.push(i);
  }
  for (let step = 1; step <= reach && frontier.length > 0; step++) {
    const next: number[] = [];
    for (const i of frontier) {
      const x = i % width;
      const origin = source[i] ?? -1;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j < 0 || j >= source.length || source[j] !== -1) continue;
        source[j] = origin;
        distance[j] = step;
        next.push(j);
      }
    }
    frontier = next;
  }
  return { source, distance };
}

/**
 * 배경을 지울 때 남은 옅은 얼룩을 없앱니다. 또렷한 부분에서 3px 넘게 떨어진 반투명 픽셀을 지우고,
 * 가장자리의 투명도 범위를 다시 폅니다.
 */
function cleanAlpha(image: Raw): Raw {
  const { data } = image;
  const { distance } = nearest(image, (i) => alphaAt(data, i) > 215, 3);
  for (let i = 0; i < distance.length; i++) {
    const alpha = alphaAt(data, i);
    data[i * 4 + 3] =
      distance[i] === 0xffff ? 0 : Math.max(0, Math.min(255, ((alpha - 24) * 255) / (240 - 24)));
  }
  return image;
}

/**
 * 파란 배경이 묻은 가장자리의 색을 안쪽 색으로 바꿉니다. 투명도는 유지해 윤곽이 거칠어지지 않습니다.
 */
function repairEdge(
  image: Raw,
  { rim, removeBlueCast = 0 }: { rim: number; removeBlueCast?: number },
): Raw {
  const { data } = image;
  const reach = Math.max(rim, removeBlueCast);
  // 그림 안쪽에도 완전히 불투명하지 않은 픽셀이 있어, 절반보다 투명한 곳만 바깥으로 봅니다.
  const { distance } = nearest(image, (i) => alphaAt(data, i) < 128, reach);
  const original = Buffer.from(data);
  const { source } = nearest(image, (i) => (distance[i] ?? 0) > rim, rim + 4);
  for (let i = 0; i < source.length; i++) {
    const nearestSource = source[i] ?? -1;
    let [r, g, b] = pixel(original, nearestSource === -1 ? i : nearestSource);
    if (removeBlueCast > 0 && b > r) {
      // 테두리 안쪽으로 번진 푸른빛도 가장자리에 가까울수록 많이 뺍니다.
      const depth = Math.min(removeBlueCast, distance[i] ?? 0);
      const keep = depth / removeBlueCast;
      const neutral = (r + g + b) / 3;
      // 완전한 회색은 옆의 따뜻한 흰색과 비교돼 초록빛으로 보이므로 초록을 조금 낮춥니다.
      r = neutral * 1.01 + (r - neutral * 1.01) * keep;
      g = neutral * 0.985 + (g - neutral * 0.985) * keep;
      b = neutral * 1.005 + (b - neutral * 1.005) * keep;
    }
    data[i * 4] = Math.min(255, r);
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = Math.min(255, b);
  }
  return image;
}

/** 투명한 여백을 잘라 내고 정사각형 가운데에 놓습니다. */
async function squareCrop(image: Raw, padding: number): Promise<Buffer> {
  const { data, info } = await toSharp(image)
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 })
    .png()
    .toBuffer({ resolveWithObject: true });
  return centered(data, info, Math.round(Math.max(info.width, info.height) * (1 + padding * 2)));
}

function centered(
  input: Input,
  { width, height }: { width: number; height: number },
  side: number,
): Promise<Buffer> {
  const left = Math.floor((side - width) / 2);
  const top = Math.floor((side - height) / 2);
  return sharp(input)
    .extend({
      left,
      top,
      right: side - width - left,
      bottom: side - height - top,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}

/** `content` 크기로 줄인 그림을 `side` 크기의 투명한 바탕 가운데에 놓습니다. */
async function onCanvas(input: Input, content: number, side: number): Promise<Buffer> {
  const { data, info } = await sharp(input)
    .resize(content, content, { fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
  return centered(data, info, side);
}

const cobalt = (side: number, radius: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">
      <linearGradient id="g" x2="0" y2="1"><stop stop-color="${COBALT.top}"/><stop offset="1" stop-color="${COBALT.bottom}"/></linearGradient>
      <rect width="${side}" height="${side}" rx="${radius}" fill="url(#g)"/>
    </svg>`,
  );

/**
 * 흰색과 투명만 있는 윤곽입니다. 눈, 입, 코랄색 귀 안쪽을 뚫어 작은 크기에서도 고양이로 보입니다.
 */
function silhouette(face: Raw): Raw {
  const { data, width, height } = face;
  const isHole = (i: number) => {
    const [r, g, b, a] = pixel(data, i);
    if (a < 200) return false;
    const isDark = r < 130 && g < 130;
    const isInnerEar = r - b > 70 && i / width < height * 0.45;
    return isDark || isInnerEar;
  };
  // 24px로 줄이면 눈이 사라지므로 구멍을 넓힙니다.
  const { distance } = nearest(face, isHole, 12);
  const result = Buffer.alloc(data.length, 255);
  for (let i = 0; i < distance.length; i++) {
    result[i * 4 + 3] = distance[i] === 0xffff ? alphaAt(data, i) : 0;
  }
  return { data: result, width, height };
}

const save = (input: Input, file: string, size?: number) => {
  const image = size ? sharp(input).resize(size, size) : sharp(input);
  const target = path.join(out, file);
  return file.endsWith('.webp')
    ? image.webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(target)
    : image.png({ compressionLevel: 9 }).toFile(target);
};

/** PNG를 담은 `.ico`입니다. 크기는 1바이트라 256은 0으로 적습니다. */
function toIco(images: readonly { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (const [index, { size, png }] of images.entries()) {
    const at = 6 + index * 16;
    header.writeUInt8(size % 256, at);
    header.writeUInt8(size % 256, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  }
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

async function savePose(name: string, square: Buffer): Promise<void> {
  await Promise.all(POSE_SIZES.map((size) => save(square, `cat/${name}-${size}.webp`, size)));
}

for (const folder of ['cat', 'app', 'tray', 'menubar', 'notification', 'android', 'web']) {
  await mkdir(path.join(out, folder), { recursive: true });
}

const face = repairEdge(await readRaw(path.join(docs, 'icon-no-bg.png')), {
  rim: 6,
  removeBlueCast: 90,
});
const faceSquare = await squareCrop(face, 0.02);
await savePose('face', faceSquare);

const generated = path.join(docs, 'images/generated');
const poses = (await readdir(generated)).filter((file) => /^cat-[a-z-]+\.png$/.test(file));
await Promise.all(
  poses.map(async (file) => {
    const image = cleanAlpha(await readRaw(path.join(generated, file)));
    await savePose(file.slice('cat-'.length, -'.png'.length), await squareCrop(image, 0.02));
  }),
);

const appIcon = repairEdge(await readRaw(path.join(docs, 'icon.png')), { rim: 6 });
const appSquare = await squareCrop(appIcon, 0);
await Promise.all([256, 512, 1024].map((size) => save(appSquare, `app/icon-${size}.png`, size)));

// 맥의 아이콘은 둘레를 비워야 다른 앱과 크기가 맞습니다.
await save(await onCanvas(appSquare, 824, 1024), 'app/icon-mac.png');

/** 작은 아이콘은 밝은 작업 표시줄에서도 보이도록 파란 바탕을 유지하고 얼굴을 더 크게 채웁니다. */
async function smallIcon(size: number, dot?: string): Promise<Buffer> {
  const side = size * 8;
  const layers = [{ input: await onCanvas(faceSquare, Math.round(side * 0.86), side) }];
  if (dot !== undefined) layers.push({ input: statusDot(side, dot) });
  const icon = await sharp(cobalt(side, side * 0.26))
    .composite(layers)
    .png()
    .toBuffer();
  return sharp(icon).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

/** 오른쪽 아래의 점입니다. 고양이와 섞이지 않게 둘레를 투명하지 않은 어두운 색으로 두릅니다. */
const statusDot = (side: number, color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">
      <circle cx="${side * 0.76}" cy="${side * 0.76}" r="${side * 0.24}" fill="#0f172a"/>
      <circle cx="${side * 0.76}" cy="${side * 0.76}" r="${side * 0.18}" fill="${color}"/>
    </svg>`,
  );

/** 트레이에서 구분할 상태입니다. 이름은 PC 앱의 `TrayStatus`와 같습니다. */
const trayDots = { normal: undefined, offline: '#f87171', approval: '#fbbf24', working: '#4ade80' };
await Promise.all(
  Object.entries(trayDots).flatMap(([status, dot]) =>
    [16, 20, 24, 32, 48].map(async (size) =>
      writeFile(path.join(out, `tray/${status}-${size}.png`), await smallIcon(size, dot)),
    ),
  ),
);

// Windows는 쓰는 곳마다 다른 크기를 고릅니다. 하나만 넣으면 작업 표시줄에서 줄여 그려 흐려집니다.
const icoImages = await Promise.all(
  [16, 20, 24, 32, 40, 48, 64, 128, 256].map(async (size) => ({
    size,
    png: await (size <= 32
      ? smallIcon(size)
      : sharp(appSquare).resize(size, size).png({ compressionLevel: 9 }).toBuffer()),
  })),
);
await writeFile(path.join(out, 'app/icon.ico'), toIco(icoImages));

const mono = await squareCrop(silhouette(face), 0);

/**
 * 맥의 메뉴 막대 아이콘입니다. macOS가 투명도만 쓰고 색은 메뉴 막대에 맞추므로, 상태는 색 대신 모양으로
 * 나눕니다. 끊기면 얼굴에 사선을 긋고, 작업 중이면 점을, 승인을 기다리면 느낌표를 붙입니다.
 */
const badge = (side: number, radius: number, more = '') =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">
      <circle cx="${side * 0.75}" cy="${side * 0.75}" r="${side * radius}"/>${more}
    </svg>`,
  );
const slash = (side: number, width: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">
      <path d="M${side * 0.1} ${side * 0.12}L${side * 0.9} ${side * 0.92}" stroke="#000" stroke-width="${side * width}" stroke-linecap="round"/>
    </svg>`,
  );
/** 얼굴을 `hole` 모양으로 비운 뒤 `mark`를 그려 둘이 붙어 보이지 않게 합니다. */
const menubarMarks = {
  normal: () => [],
  offline: (side: number) => [
    { input: slash(side, 0.2), blend: 'dest-out' as const },
    { input: slash(side, 0.085) },
  ],
  working: (side: number) => [
    { input: badge(side, 0.26), blend: 'dest-out' as const },
    { input: badge(side, 0.17) },
  ],
  approval: (side: number) => [
    { input: badge(side, 0.32), blend: 'dest-out' as const },
    { input: badge(side, 0.25) },
    {
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">
          <path d="M${side * 0.75} ${side * 0.61}V${side * 0.76}" stroke="#000" stroke-width="${side * 0.075}" stroke-linecap="round"/>
          <circle cx="${side * 0.75}" cy="${side * 0.88}" r="${side * 0.043}"/>
        </svg>`,
      ),
      blend: 'dest-out' as const,
    },
  ],
};
await Promise.all(
  Object.entries(menubarMarks).flatMap(([status, marksOf]) =>
    [1, 2].map(async (scale) => {
      const size = 18 * scale;
      const side = size * 8;
      const image = await sharp(await onCanvas(mono, side, side))
        .composite(marksOf(side))
        .png()
        .toBuffer();
      const black = await sharp(image)
        .resize(size, size)
        .linear([0, 0, 0, 1], [0, 0, 0, 0])
        .toBuffer();
      const suffix = scale === 1 ? '' : `@${scale}x`;
      await save(black, `menubar/menubar-${status}${suffix}.png`);
    }),
  ),
);

// 안드로이드 화면 밀도별 24dp 크기입니다.
const densities = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 };
await Promise.all(
  Object.entries(densities).map(async ([density, size]) => {
    const icon = await onCanvas(mono, Math.round(size * 0.92), size);
    await save(icon, `notification/notification-${density}.png`);
  }),
);

// 적응형 아이콘은 108dp 중 가운데 66dp 원 안만 항상 보입니다. 4배(xxxhdpi) 크기로 만듭니다.
const ADAPTIVE = 432;
const SAFE = 250;
await save(await onCanvas(faceSquare, SAFE, ADAPTIVE), 'android/ic-launcher-foreground.png');
await save(await onCanvas(mono, SAFE, ADAPTIVE), 'android/ic-launcher-monochrome.png');
await save(cobalt(ADAPTIVE, 0), 'android/ic-launcher-background.png');
// 안드로이드 12 이상의 스플래시: 288dp 중 가운데 192dp 원 안에 그립니다.
await save(await onCanvas(faceSquare, 640, 1152), 'android/splash-icon.png');

// 아이폰이 모서리를 직접 자르므로 바탕을 끝까지 채웁니다. 안드로이드의 원형에도 얼굴이 잘리지 않습니다.
const webIcon = await sharp(cobalt(1024, 0))
  .composite([{ input: await onCanvas(faceSquare, 760, 1024) }])
  .png()
  .toBuffer();
await save(webIcon, 'web/apple-touch-icon.png', 180);
await Promise.all([192, 512].map((size) => save(webIcon, `web/icon-${size}.png`, size)));

console.log(
  `이미지를 만들었습니다: 고양이 ${poses.length + 1}종, 앱, 트레이, 메뉴 막대, 알림, 안드로이드, 웹`,
);
