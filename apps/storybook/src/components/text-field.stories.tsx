import { EyeIcon, EyeSlashIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { IconButton, TextArea, TextField } from '@tethercat/ui';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const meta = {
  title: '컴포넌트/TextField, TextArea',
  component: TextField,
  args: { label: '기기 이름' },
} satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

const wide = 'flex-col flex-nowrap items-stretch gap-5';

export const States: Story = {
  name: '모든 상태',
  render: () => (
    <Page>
      <Specimen name="TextField" className={wide}>
        <TextField label="기기 이름" placeholder="예: 내 휴대폰" />
        <TextField
          label="포커스"
          defaultValue="거실 PC"
          hint="다른 기기와 구분할 이름입니다."
          // 상자에 포커스 모양을 보여 주려고 상위 요소에 붙입니다.
          className="[&>div]:bg-bg [&>div]:outline-focus"
        />
        <TextField
          label="중계 서버 주소"
          defaultValue="relay.example"
          error="https://로 시작하는 주소를 입력해 주세요."
        />
        <TextField label="비활성" defaultValue="바꿀 수 없습니다" disabled />
        <TextField
          label="대화 검색"
          hideLabel
          type="search"
          placeholder="대화 검색"
          icon={<MagnifyingGlassIcon weight="bold" />}
        />
      </Specimen>
      <Specimen name="TextArea" className={wide}>
        <TextArea label="작업 지시" placeholder="무엇을 도와드릴까요?" />
        <TextArea
          label="오류"
          defaultValue="이번 주 회의록을 정리해 줘"
          error="폴더를 먼저 골라 주세요."
        />
        <TextArea label="비활성" defaultValue="작업이 끝나면 다시 쓸 수 있습니다" disabled />
      </Specimen>
    </Page>
  ),
};

function PasswordField() {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <TextField
      label="비밀번호"
      type={isVisible ? 'text' : 'password'}
      autoComplete="off"
      trailing={
        <IconButton
          size="sm"
          label={isVisible ? '비밀번호 숨기기' : '비밀번호 보기'}
          icon={isVisible ? <EyeSlashIcon /> : <EyeIcon />}
          onClick={() => {
            setIsVisible(!isVisible);
          }}
        />
      }
    />
  );
}

export const TrailingButton: Story = {
  name: '뒤쪽 버튼',
  render: () => (
    <Page>
      <PasswordField />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText('비밀번호');
    await userEvent.type(input, 'sample');
    await expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(canvas.getByRole('button', { name: '비밀번호 보기' }));
    await expect(input).toHaveAttribute('type', 'text');
    await expect(input).toHaveValue('sample');
  },
};

export const ErrorIsAnnounced: Story = {
  name: '오류가 입력과 연결됨',
  render: () => (
    <Page>
      <TextField label="기기 이름" error="이름을 입력해 주세요." />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText('기기 이름');
    await expect(input).toBeInvalid();
    await expect(input).toHaveAccessibleDescription('이름을 입력해 주세요.');
  },
};
