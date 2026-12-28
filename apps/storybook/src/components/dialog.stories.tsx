import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTrigger,
  Mascot,
  TextField,
} from '@tethercat/ui';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { Page } from '../layout.js';

const onDelete = fn();

const meta = {
  title: '컴포넌트/Dialog, AlertDialog',
  beforeEach: () => {
    onDelete.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function RenameDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">이름 바꾸기</Button>
      </DialogTrigger>
      <DialogContent
        title="대화 이름 바꾸기"
        description="목록에서 알아보기 쉬운 이름을 적어 주세요."
        closeLabel="닫기"
        footer={
          <>
            <DialogClose asChild>
              <Button variant="ghost">취소</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button>저장</Button>
            </DialogClose>
          </>
        }
      >
        <TextField label="이름" defaultValue="여행 사진 정리" />
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog() {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="danger">대화 삭제</Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        image={<Mascot pose="waiting" size={112} />}
        title="이 대화를 삭제할까요?"
        description="주고받은 메시지가 모두 지워지고 되돌릴 수 없습니다."
        cancelLabel="취소"
        actionLabel="삭제"
        tone="danger"
        onAction={onDelete}
      />
    </AlertDialog>
  );
}

const renderDialog = () => (
  <Page className="items-start">
    <RenameDialog />
  </Page>
);

export const DialogOpen: Story = {
  name: 'Dialog 열린 모습',
  render: renderDialog,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: '이름 바꾸기' }));
    await screen.findByRole('dialog', { name: '대화 이름 바꾸기' });
  },
};

export const DialogKeyboard: Story = {
  name: 'Dialog 키보드',
  render: renderDialog,
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: '이름 바꾸기' });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    // 포커스는 대화상자 밖으로 나가지 않습니다.
    for (let count = 0; count < 5; count++) {
      await userEvent.tab();
      await expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await expect(trigger).toHaveFocus();
  },
};

const renderAlertDialog = () => (
  <Page className="items-start">
    <DeleteDialog />
  </Page>
);

export const AlertDialogOpen: Story = {
  name: 'AlertDialog 열린 모습',
  render: renderAlertDialog,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: '대화 삭제' }));
    await screen.findByRole('alertdialog', { name: '이 대화를 삭제할까요?' });
  },
};

export const AlertDialogKeyboard: Story = {
  name: 'AlertDialog 키보드',
  render: renderAlertDialog,
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: '대화 삭제' });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('alertdialog');
    await waitFor(() => expect(screen.getByRole('button', { name: '취소' })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await expect(trigger).toHaveFocus();
    await expect(onDelete).not.toHaveBeenCalled();

    await userEvent.keyboard('{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: '삭제' }));
    await expect(onDelete).toHaveBeenCalledOnce();
  },
};
