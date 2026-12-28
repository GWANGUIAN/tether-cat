import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

type Theme = 'light' | 'dark';

function color(name: string, theme: Theme): string {
  const value = new RegExp(`--color-${name}:\\s*([^;]+);`).exec(css)?.[1];
  const colors = value?.match(/#[0-9a-f]{6}/g);
  const found = theme === 'light' ? colors?.[0] : colors?.at(-1);
  if (found === undefined) throw new Error(`색을 찾지 못했습니다: ${name}`);
  return found;
}

function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(foreground: string, background: string, theme: Theme): number {
  const a = luminance(color(foreground, theme));
  const b = luminance(color(background, theme));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const surfaces = ['bg', 'elevated', 'surface', 'surface-strong'];
const tones = ['primary', 'accent', 'success', 'danger'];

const textPairs = [
  ...['text', 'text-muted'].flatMap((text) => surfaces.map((surface) => [text, surface] as const)),
  ['text', 'user-bubble'] as const,
  ['text', 'raised'] as const,
  ...tones.flatMap((tone) => [
    [`on-${tone}`, tone] as const,
    [`${tone}-strong`, `${tone}-soft`] as const,
    [`${tone}-strong`, 'bg'] as const,
    ['text', `${tone}-soft`] as const,
  ]),
];

// 글자가 아닌 테두리와 표시는 3:1이면 됩니다(WCAG 1.4.11).
const shapePairs = [
  ['control', 'bg'],
  ['control', 'surface'],
  ['control', 'elevated'],
  ['focus', 'bg'],
  ['focus', 'surface-strong'],
  ['danger', 'surface-strong'],
] as const;

describe.each(['light', 'dark'] as const)('%s 테마의 대비', (theme) => {
  it.each(textPairs)('글자 %s / 바탕 %s은 4.5:1 이상', (text, surface) => {
    expect(contrast(text, surface, theme)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(shapePairs)('표시 %s / 바탕 %s은 3:1 이상', (shape, surface) => {
    expect(contrast(shape, surface, theme)).toBeGreaterThanOrEqual(3);
  });
});
