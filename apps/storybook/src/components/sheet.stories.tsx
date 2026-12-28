import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Accordion,
  AccordionItem,
  Button,
  List,
  ListItem,
  Sheet,
  SheetContent,
  SheetTrigger,
} from '@tethercat/ui';
import { expect, fireEvent, screen, userEvent, waitFor, within } from 'storybook/test';
import { Page } from '../layout.js';

const meta = { title: '컴포넌트/Sheet' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function ResultSheet() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary">결과 보기</Button>
      </SheetTrigger>
      <SheetContent
        title="여행 사진 정리"
        description="완료 · 5분 전"
        closeLabel="닫기"
        footer={
          <Button block size="lg">
            폴더 열기
          </Button>
        }
      >
        <List variant="card">
          <ListItem title="정리한 사진" meta="248장" />
          <ListItem title="새로 만든 폴더" meta="6개" />
          <ListItem title="중복으로 남겨 둔 사진" meta="12장" />
        </List>
        <Accordion type="single" collapsible className="mt-2">
          <AccordionItem value="steps" title="과정 보기" meta="38단계 · 4분 12초">
            날짜와 장소를 읽어 폴더를 나누고, 이름이 겹치는 사진은 옮기지 않았습니다.
          </AccordionItem>
        </Accordion>
      </SheetContent>
    </Sheet>
  );
}

const render = () => (
  <Page className="items-start">
    <ResultSheet />
  </Page>
);

async function open(canvasElement: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(within(canvasElement).getByRole('button', { name: '결과 보기' }));
  const sheet = await screen.findByRole('dialog', { name: '여행 사진 정리' });
  await Promise.allSettled(sheet.getAnimations().map((animation) => animation.finished));
  return sheet;
}

export const Open: Story = {
  name: '열린 모습',
  render,
  play: async ({ canvasElement }) => {
    await open(canvasElement);
  },
};

export const Keyboard: Story = {
  name: '키보드로 열고 닫기',
  render,
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: '결과 보기' });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await expect(trigger).toHaveFocus();
  },
};

const at = (clientY: number) => ({ pointerId: 7, button: 0, clientX: 180, clientY });

/** 제목 부분을 `distance`만큼 천천히 끕니다. */
async function drag(sheet: HTMLElement, distance: number): Promise<void> {
  const handle = sheet.querySelector('header');
  if (!handle) throw new Error('손잡이를 찾지 못했습니다.');
  // 만들어 낸 포인터는 브라우저가 붙잡을 수 없습니다.
  handle.setPointerCapture = () => undefined;
  await fireEvent.pointerDown(handle, at(100));
  await fireEvent.pointerMove(handle, at(100 + distance));
  await new Promise((resolve) => setTimeout(resolve, 120));
  await fireEvent.pointerUp(handle, at(100 + distance));
}

export const Drag: Story = {
  name: '끌어 내려 닫기',
  render,
  play: async ({ canvasElement }) => {
    const sheet = await open(canvasElement);
    await drag(sheet, 40);
    await expect(sheet.style.getPropertyValue('--sheet-offset')).toBe('');
    await expect(sheet).toHaveAttribute('data-state', 'open');

    await drag(sheet, 220);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await expect(within(canvasElement).getByRole('button', { name: '결과 보기' })).toHaveFocus();
  },
};
