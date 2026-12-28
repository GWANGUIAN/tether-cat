import {
  DotsThreeIcon,
  FolderIcon,
  PencilSimpleIcon,
  PushPinIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from '@tethercat/ui';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { openPopupA11y } from '../a11y-exceptions.js';
import { Page } from '../layout.js';

const onRename = fn();

const meta = {
  title: '컴포넌트/DropdownMenu',
  beforeEach: () => {
    onRename.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const render = () => (
  <Page>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton variant="secondary" label="대화 메뉴" icon={<DotsThreeIcon weight="bold" />} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>여행 사진 정리</DropdownMenuLabel>
        <DropdownMenuItem icon={<PushPinIcon />}>위에 고정</DropdownMenuItem>
        <DropdownMenuItem icon={<PencilSimpleIcon />} meta="F2" onSelect={onRename}>
          이름 바꾸기
        </DropdownMenuItem>
        <DropdownMenuItem icon={<FolderIcon />} disabled>
          폴더 바꾸기
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<TrashIcon />} tone="danger">
          삭제
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </Page>
);

export const Open: Story = {
  name: '열린 모습',
  parameters: openPopupA11y,
  render,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: '대화 메뉴' }));
    await screen.findByRole('menu');
    await userEvent.keyboard('{ArrowDown}');
  },
};

export const Keyboard: Story = {
  name: '키보드로 열고 닫기',
  render,
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: '대화 메뉴' });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('menu');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await expect(trigger).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '위에 고정' })).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await expect(onRename).toHaveBeenCalledOnce();
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
