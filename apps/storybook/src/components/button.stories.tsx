import { ArrowRightIcon, PaperPlaneTiltIcon, TrashIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, type ButtonProps, type ButtonVariant } from '@tethercat/ui';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const meta = {
  title: '컴포넌트/Button',
  component: Button,
  args: { children: '보내기', onClick: fn() },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

const variants: [ButtonVariant, string][] = [
  ['primary', '연결하기'],
  ['secondary', '나중에 하기'],
  ['ghost', '건너뛰기'],
  ['danger', '삭제하기'],
];

export const States: Story = {
  name: '모든 상태',
  render: () => (
    <Page>
      {variants.map(([variant, text]) => (
        <Specimen key={variant} name={`${variant}: 기본, 올림, 누름, 포커스, 비활성, 처리 중`}>
          <Button variant={variant}>{text}</Button>
          <Button variant={variant} className="is-hovered">
            {text}
          </Button>
          <Button variant={variant} className="is-pressed">
            {text}
          </Button>
          <Button variant={variant} className="is-focused">
            {text}
          </Button>
          <Button variant={variant} disabled>
            {text}
          </Button>
          <Button variant={variant} loading>
            {text}
          </Button>
        </Specimen>
      ))}
      <Specimen name="크기: sm, md, lg">
        <Button size="sm">확인</Button>
        <Button size="md">확인</Button>
        <Button size="lg">확인</Button>
      </Specimen>
      <Specimen name="아이콘">
        <Button size="sm" variant="secondary" icon={<ArrowRightIcon weight="bold" />}>
          이어서 하기
        </Button>
        <Button icon={<PaperPlaneTiltIcon weight="fill" />}>보내기</Button>
        <Button size="lg" variant="danger" icon={<TrashIcon weight="fill" />}>
          대화 삭제
        </Button>
      </Specimen>
      <Specimen name="폭 채우기, 긴 글">
        <Button block size="lg">
          휴대폰을 PC에 연결하고 첫 대화를 시작하기
        </Button>
      </Specimen>
    </Page>
  ),
};

const renderButton = (args: ButtonProps) => (
  <Page className="items-start">
    <Button {...args} />
  </Page>
);

export const Press: Story = {
  name: '누르기',
  render: renderButton,
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: '보내기' });
    await userEvent.click(button);
    button.focus();
    await userEvent.keyboard('{Enter}');
    await expect(args.onClick).toHaveBeenCalledTimes(2);
    await expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};

export const LoadingBlocksPress: Story = {
  name: '처리 중에는 눌리지 않음',
  args: { loading: true },
  render: renderButton,
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: '보내기' });
    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
    await expect(button).toHaveFocus();
  },
};
