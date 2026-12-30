import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

const boundsSchema = z.object({
  x: z.int(),
  y: z.int(),
  width: z.int().positive(),
  height: z.int().positive(),
});
export type Bounds = z.infer<typeof boundsSchema>;

const windowStateSchema = z.object({ bounds: boundsSchema, maximized: z.boolean() });
export type WindowState = z.infer<typeof windowStateSchema>;

/** 저장한 적이 없거나 읽을 수 없으면 `undefined`이며, 기본 크기로 엽니다. */
export function loadWindowState(file: string): WindowState | undefined {
  try {
    return windowStateSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return undefined;
  }
}

export function saveWindowState(file: string, state: WindowState): void {
  writeFileSync(file, JSON.stringify(state));
}

const DEFAULT_SIZE = { width: 1440, height: 960 };

/** 처음 여는 창의 크기입니다. 작은 화면에서는 화면을 넘지 않게 줄입니다. */
export function defaultSize(area: Bounds | undefined): { width: number; height: number } {
  if (!area) return DEFAULT_SIZE;
  return {
    width: Math.min(DEFAULT_SIZE.width, area.width),
    height: Math.min(DEFAULT_SIZE.height, area.height),
  };
}

/** 끌어서 옮길 수 있으려면 상단바가 이만큼은 보여야 합니다. */
const MIN_VISIBLE_WIDTH = 120;
/** renderer의 상단바 높이와 같습니다(`app.css`의 `--titlebar-height`). */
export const TITLE_BAR_HEIGHT = 40;

/**
 * 모니터가 빠졌거나 해상도가 바뀌어 상단바를 잡을 수 없으면 가장 가까운 화면 안으로 옮깁니다.
 * `areas`는 작업 표시줄을 뺀 모니터마다의 영역이며, 첫 번째가 주 모니터입니다.
 */
export function fitToScreens(bounds: Bounds, areas: readonly Bounds[]): Bounds {
  const isReachable = areas.some((area) => {
    const visible =
      Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
    const isBarInside = bounds.y >= area.y && bounds.y + TITLE_BAR_HEIGHT <= area.y + area.height;
    return visible >= MIN_VISIBLE_WIDTH && isBarInside;
  });
  const [nearest] = areas.toSorted((a, b) => distance(bounds, a) - distance(bounds, b));
  if (isReachable || !nearest) return bounds;
  const width = Math.min(bounds.width, nearest.width);
  const height = Math.min(bounds.height, nearest.height);
  return {
    x: clamp(bounds.x, nearest.x, nearest.x + nearest.width - width),
    y: clamp(bounds.y, nearest.y, nearest.y + nearest.height - height),
    width,
    height,
  };
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** 한 방향으로 떨어진 거리입니다. 겹치면 0입니다. */
const gap = (start: number, size: number, otherStart: number, otherSize: number) =>
  Math.max(0, otherStart - (start + size), start - (otherStart + otherSize));

function distance(a: Bounds, b: Bounds): number {
  return Math.hypot(gap(a.x, a.width, b.x, b.width), gap(a.y, a.height, b.y, b.height));
}
