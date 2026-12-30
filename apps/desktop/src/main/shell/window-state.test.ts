import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { defaultSize, fitToScreens, loadWindowState, saveWindowState } from './window-state.js';

const root = mkdtempSync(join(tmpdir(), 'tethercat-window-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const main = { x: 0, y: 0, width: 1920, height: 1040 };
const left = { x: -2560, y: 0, width: 2560, height: 1392 };
const size = { width: 920, height: 680 };

describe('창 위치', () => {
  it('저장한 크기, 위치, 최대화를 다시 읽고, 깨진 파일은 무시합니다', () => {
    const file = join(root, 'window.json');
    expect(loadWindowState(file)).toBeUndefined();
    const state = { bounds: { x: -100, y: 20, ...size }, maximized: true };
    saveWindowState(file, state);
    expect(loadWindowState(file)).toEqual(state);
    writeFileSync(file, '{"bounds":{"x":"0"}}');
    expect(loadWindowState(file)).toBeUndefined();
  });

  it('처음에는 넉넉한 크기로 열고, 작은 화면에서는 화면에 맞춥니다', () => {
    expect(defaultSize(main)).toEqual({ width: 1440, height: 960 });
    expect(defaultSize({ x: 0, y: 0, width: 1366, height: 728 })).toEqual({
      width: 1366,
      height: 728,
    });
  });

  it('상단바를 잡을 수 있으면 화면에 걸쳐 있어도 그대로 둡니다', () => {
    for (const position of [
      { x: 100, y: 100 },
      { x: -2000, y: 300 },
      { x: 1700, y: 900 },
    ]) {
      const bounds = { ...position, ...size };
      expect(fitToScreens(bounds, [main, left])).toBe(bounds);
    }
  });

  it('모니터가 빠져 화면 밖이 되면 가까운 화면 안으로 옮깁니다', () => {
    expect(fitToScreens({ x: -2000, y: 300, ...size }, [main])).toEqual({ x: 0, y: 300, ...size });
    expect(fitToScreens({ x: 5000, y: -900, ...size }, [main, left])).toEqual({
      x: 1000,
      y: 0,
      ...size,
    });
  });

  it('더 작은 화면으로 옮기면 크기도 줄입니다', () => {
    const small = { x: 0, y: 0, width: 800, height: 560 };
    expect(fitToScreens({ x: -2000, y: 0, ...size }, [small])).toEqual(small);
  });
});
