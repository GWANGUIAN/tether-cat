import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, List, ListItem, Mascot, type MascotPose } from '@tethercat/ui';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const meta = { title: '기초/토큰과 브랜드' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const colorGroups = [
  { name: '바탕', tokens: ['bg', 'elevated', 'surface', 'surface-strong', 'user-bubble'] },
  { name: '글자와 선', tokens: ['text', 'text-muted', 'control', 'line'] },
  ...['primary', 'accent', 'success', 'danger'].map((tone) => ({
    name: tone,
    tokens: [tone, `on-${tone}`, `${tone}-soft`, `${tone}-strong`],
  })),
];

export const Colors: Story = {
  name: '색',
  render: () => (
    <Page>
      {colorGroups.map((group) => (
        <Specimen key={group.name} name={group.name} className="items-start">
          {group.tokens.map((token) => (
            <div key={token} className="flex w-24 flex-col gap-1.5">
              <div
                className="squircle h-16 rounded-md inset-ring inset-ring-line"
                style={{ background: `var(--color-${token})` }}
              />
              <span className="text-caption">{token}</span>
            </div>
          ))}
        </Specimen>
      ))}
    </Page>
  ),
};

export const Typography: Story = {
  name: '글자',
  render: () => (
    <Page>
      <Specimen name="display 26/700">
        <p className="text-display font-bold">폰에서 말하면 PC가 움직입니다</p>
      </Specimen>
      <Specimen name="title 20/700">
        <p className="text-title font-bold">사진 정리를 마쳤습니다</p>
      </Specimen>
      <Specimen name="body 16/1.6">
        <p>
          날짜와 장소를 기준으로 폴더를 나눴습니다. 이름이 같은 사진은 덮어쓰지 않고 따로 모아
          두었으니 확인한 뒤 지워 주세요.
        </p>
      </Specimen>
      <Specimen name="label 15/1.45">
        <p className="text-label font-semibold">변경한 파일</p>
      </Specimen>
      <Specimen name="caption 13/1.5">
        <p className="text-caption text-text-muted">완료 · 5분 전</p>
      </Specimen>
      <Specimen name="고정폭 숫자">
        <p className="text-title font-bold tabular-nums">
          111,111
          <br />
          284,960
        </p>
      </Specimen>
    </Page>
  ),
};

export const Shapes: Story = {
  name: '모서리와 그림자',
  render: () => (
    <Page>
      <Specimen name="xs 6, sm 10, md 14, card 20, sheet 28">
        <div className="size-20 rounded-xs bg-surface-strong" />
        <div className="size-20 rounded-sm bg-surface-strong" />
        <div className="size-20 rounded-md bg-surface-strong" />
        <div className="squircle size-20 rounded-card bg-surface-strong" />
        <div className="squircle size-20 rounded-sheet bg-surface-strong" />
      </Specimen>
      <Specimen name="떠 있는 요소에만 그림자를 씁니다">
        <div className="squircle size-24 rounded-card bg-elevated shadow-float" />
      </Specimen>
    </Page>
  ),
};

function MotionDemo() {
  const [round, setRound] = useState(0);
  return (
    <Page>
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => {
          setRound(round + 1);
        }}
      >
        다시 보기
      </Button>
      <List key={round} reveal variant="card">
        {[
          '버튼은 누르면 살짝 작아집니다',
          '목록은 차례로 나타납니다',
          '시트는 손가락을 따라옵니다',
        ].map((title) => (
          <ListItem key={title} title={title} />
        ))}
      </List>
      <p className="text-caption text-text-muted">
        기기에서 움직임 줄이기를 켜면 이동과 크기 변화 없이 투명도만 바뀝니다.
      </p>
    </Page>
  );
}

export const Motion: Story = {
  name: '모션',
  render: () => <MotionDemo />,
  play: async () => {
    const isReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const styles = getComputedStyle(document.documentElement);
    await expect(styles.getPropertyValue('--motion-press').trim()).toBe(isReduced ? '1' : '0.97');
    await expect(styles.getPropertyValue('--motion-rise').trim()).toBe(isReduced ? '0px' : '10px');
  },
};

const poses: [MascotPose, string][] = [
  ['face', '얼굴'],
  ['hello', '인사'],
  ['thinking', '생각 중'],
  ['working', '작업 중'],
  ['waiting', '승인 대기'],
  ['done', '완료'],
  ['error', '오류'],
  ['sleeping', '오프라인'],
  ['connect', '연결'],
  ['empty-chat', '빈 대화'],
  ['folder', '폴더'],
  ['connectors', '연동'],
  ['notification', '알림'],
];

export const Cats: Story = {
  name: '고양이',
  render: () => (
    <div className="min-h-dvh">
      {(['light', 'dark'] as const).map((theme) => (
        <section key={theme} data-theme={theme} className="bg-bg px-4 py-8 text-text">
          <div className="mx-auto max-w-3xl">
            <h2 className="mb-4 text-caption font-medium text-text-muted">
              {theme === 'light' ? '밝은 배경' : '어두운 배경'}
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-4">
              {poses.map(([pose, name]) => (
                <li key={pose} className="flex flex-col items-center gap-2 text-caption">
                  <Mascot pose={pose} size={112} />
                  <span className="flex items-center gap-2">
                    <Mascot pose={pose} size={40} />
                    {name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const images = [...canvasElement.querySelectorAll('img')];
    await Promise.all(images.map((image) => image.decode()));
    await expect(images).toHaveLength(poses.length * 4);
  },
};

const icons = import.meta.glob<string>(
  '../../../../packages/ui/assets/{app,tray,notification,android}/*.png',
  { eager: true, query: '?url', import: 'default' },
);

export const AppIcons: Story = {
  name: '앱, 트레이, 알림 아이콘',
  render: () => (
    <div className="grid min-h-dvh content-start gap-px sm:grid-cols-2">
      {(['light', 'dark'] as const).map((theme) => (
        <section
          key={theme}
          data-theme={theme}
          className="flex flex-wrap content-start items-end gap-6 bg-surface-strong p-6"
        >
          {Object.entries(icons).map(([file, url]) => (
            <img key={file} src={url} alt={file.split('/').at(-1)} className="max-w-32" />
          ))}
        </section>
      ))}
    </div>
  ),
};
