import { ListIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ChatHeader,
  Composer,
  IconButton,
  List,
  Markdown,
  MascotStatus,
  MessageBubble,
  MessageGroup,
  RoomListItem,
  ScrollToBottom,
  type ComposerProps,
  type MascotState,
} from '@tethercat/ui';
import { useState } from 'react';
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { openPopupA11y } from '../a11y-exceptions.js';
import { composerLabels, markdownLabels } from '../labels.js';
import { Page, Specimen } from '../layout.js';

const onSend = fn();
const onSendNow = fn();
const onStop = fn();
const onRetry = fn();

const meta = {
  title: '채팅/대화',
  beforeEach: () => {
    for (const mock of [onSend, onSendNow, onStop, onRetry]) mock.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col flex-nowrap items-stretch';

export const Messages: Story = {
  name: 'MessageBubble, MessageGroup',
  render: () => (
    <Page>
      <Specimen name="사용자, 답변 묶음" className={column}>
        <MessageGroup from="user" label="내가 보냄" time="오후 2:14">
          <MessageBubble from="user">이번 주 회의록을 찾아서</MessageBubble>
          <MessageBubble from="user">
            {'한 장으로 정리해 줘.\n결정된 일만 있으면 돼.'}
          </MessageBubble>
        </MessageGroup>
        <MessageGroup from="assistant" label="테더캣의 답변" time="오후 2:15">
          <MessageBubble from="assistant">회의록 세 개를 찾았습니다.</MessageBubble>
          <MessageBubble from="assistant">
            <Markdown labels={markdownLabels}>**결정된 일**만 골라 정리하겠습니다.</Markdown>
          </MessageBubble>
        </MessageGroup>
      </Specimen>
      <Specimen name="전송 중, 미전송, 전달됨, 실패" className={column}>
        <MessageGroup from="user" label="내가 보냄">
          <MessageBubble from="user" delivery={{ status: 'sending', text: '보내는 중' }}>
            보내는 중인 글
          </MessageBubble>
          <MessageBubble from="user" delivery={{ status: 'queued', text: '연결되면 보냅니다' }}>
            폰에 보관한 글
          </MessageBubble>
          <MessageBubble from="user" delivery={{ status: 'delivered', text: '전달됨' }}>
            전달된 글
          </MessageBubble>
          <MessageBubble
            from="user"
            delivery={{
              status: 'failed',
              text: '보내지 못했습니다',
              actions: [{ label: '다시 보내기', onSelect: onRetry }],
            }}
          >
            실패한 글
          </MessageBubble>
        </MessageGroup>
      </Specimen>
      <Specimen name="스트리밍" className={column}>
        <MessageBubble from="assistant" streaming>
          <Markdown labels={markdownLabels} streaming>
            회의록을 읽고 있습니다. 먼저 **월요일 회
          </Markdown>
        </MessageBubble>
      </Specimen>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: '다시 보내기' }));
    await expect(onRetry).toHaveBeenCalledOnce();
  },
};

const states: [MascotState, string][] = [
  ['idle', '무엇이든 시켜 주세요'],
  ['thinking', '생각하는 중'],
  ['working', '메일을 찾는 중'],
  ['waiting', '승인을 기다리는 중'],
  ['done', '작업을 마쳤습니다'],
  ['error', '작업이 멈췄습니다'],
  ['offline', 'PC와 연결이 끊겼습니다'],
];

export const Headers: Story = {
  name: 'ChatHeader, MascotStatus',
  render: () => (
    <Page>
      <Specimen name="ChatHeader" className={column}>
        <ChatHeader
          className="relative"
          title="회의록 요약"
          state="working"
          statusText="메일을 찾는 중"
          leading={<IconButton label="대화 목록" icon={<ListIcon />} />}
          trailing={<IconButton label="대화 검색" icon={<MagnifyingGlassIcon />} />}
        />
      </Specimen>
      <Specimen name="MascotStatus" className={column}>
        {states.map(([state, text]) => (
          <div key={state} className="flex items-center gap-3">
            <MascotStatus state={state} />
            <span className="min-w-0 text-label">{text}</span>
          </div>
        ))}
      </Specimen>
    </Page>
  ),
};

export const MissingMascot: Story = {
  name: '그림이 없으면 기본 고양이',
  render: () => (
    <Page>
      <MascotStatus state="working" label="작업 중" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    void fireEvent.error(canvas.getByRole('img', { name: '작업 중' }));
    await waitFor(() =>
      expect(canvas.getByRole('img', { name: '작업 중' }).getAttribute('src')).toMatch(/face-256/),
    );
  },
};

function LiveComposer({ value: initial = '', ...props }: Partial<ComposerProps>) {
  const [value, setValue] = useState(initial);
  return (
    <Composer
      labels={composerLabels}
      value={value}
      onValueChange={setValue}
      onSend={onSend}
      onAttach={fn()}
      onRemoveAttachment={fn()}
      voice={{ listening: false, onToggle: fn() }}
      {...props}
    />
  );
}

const run = { stopping: false, onStop, onSendNow };

export const Composers: Story = {
  name: 'Composer',
  render: () => (
    <Page>
      <Specimen name="빈 상태" className={column}>
        <LiveComposer />
      </Specimen>
      <Specimen name="입력 중" className={column}>
        <LiveComposer value="이번 주 회의록을 정리해 줘" />
      </Specimen>
      <Specimen name="첨부: 완료, 올리는 중" className={column}>
        <LiveComposer
          attachments={[
            { id: '1', name: '회의록.pdf' },
            { id: '2', name: '화이트보드 사진.jpg', loading: true },
          ]}
        />
      </Specimen>
      <Specimen name="실행 중: 중단" className={column}>
        <LiveComposer run={run} />
      </Specimen>
      <Specimen name="실행 중: 중단하는 중" className={column}>
        <LiveComposer run={{ ...run, stopping: true }} />
      </Specimen>
      <Specimen name="실행 중: 추가 지시" className={column}>
        <LiveComposer
          run={run}
          value="표로 만들어 줘"
          hint={{
            kind: 'info',
            text: '다음 단계에 반영합니다. 길게 누르면 바로 반영할 수 있습니다.',
          }}
        />
      </Specimen>
      <Specimen name="오프라인" className={column}>
        <LiveComposer
          value="사진도 정리해 줘"
          hint={{ kind: 'offline', text: 'PC와 연결되면 보냅니다.' }}
        />
      </Specimen>
      <Specimen name="음성" className={column}>
        <LiveComposer value="내일 아침에" voice={{ listening: true, onToggle: fn() }} />
      </Specimen>
    </Page>
  ),
};

export const ComposerButtons: Story = {
  name: '글이 있으면 보내기, 없으면 중단',
  render: () => (
    <Page>
      <LiveComposer run={run} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '작업 중단' }));
    await expect(onStop).toHaveBeenCalledOnce();
    await userEvent.type(canvas.getByRole('textbox', { name: '메시지' }), '표로');
    await expect(canvas.queryByRole('button', { name: '작업 중단' })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: '보내기' }));
    await expect(onSend).toHaveBeenCalledOnce();
  },
};

export const SendNow: Story = {
  name: '길게 눌러 지금 바로 반영',
  parameters: openPopupA11y,
  render: () => (
    <Page>
      <LiveComposer run={run} value="표로 만들어 줘" />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const send = within(canvasElement).getByRole('button', { name: '보내기' });
    void fireEvent.contextMenu(send);
    const item = await screen.findByRole('menuitem', { name: '지금 바로 반영' });
    // 길게 누른 손가락을 떼면서 생기는 click입니다.
    void fireEvent.click(send);
    await expect(onSend).not.toHaveBeenCalled();
    await userEvent.click(item);
    await expect(onSendNow).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
  },
};

export const KoreanComposition: Story = {
  name: '한글 조합 중 Enter는 보내지 않음',
  render: () => (
    <Page>
      <LiveComposer value="안녕" sendOnEnter />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('textbox', { name: '메시지' });
    void fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    void fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    void fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    await expect(onSend).not.toHaveBeenCalled();
    void fireEvent.keyDown(input, { key: 'Enter' });
    await expect(onSend).toHaveBeenCalledOnce();
  },
};

export const Rooms: Story = {
  name: 'RoomListItem',
  render: () => (
    <Page>
      <List>
        <RoomListItem
          title="회의록 요약"
          preview="메일을 보내도 될까요?"
          time="오후 2:14"
          activity={{ state: 'waiting', label: '승인 필요' }}
          pinnedLabel="고정됨"
          onSelect={fn()}
        />
        <RoomListItem
          title="여행 사진 정리"
          preview="사진 248장 중 156장을 옮겼습니다."
          time="오후 1:50"
          activity={{ state: 'working', label: '실행 중' }}
          folder="사진"
          onSelect={fn()}
        />
        <RoomListItem
          title="블로그 글 다듬기"
          preview="맞춤법 12곳을 고쳤습니다."
          time="어제"
          unread={{ count: 3, label: '읽지 않은 메시지 3개' }}
          folder="블로그"
          onSelect={fn()}
        />
        <RoomListItem
          title="지금 열린 대화"
          preview="무엇을 도와드릴까요?"
          time="어제"
          selected
          onSelect={fn()}
        />
        <RoomListItem
          title="12월 지출을 항목별로 나눠서 가계부 표로 만들고 지난달과 비교하기"
          preview="12월 지출을 분류했습니다."
          time="12월 24일"
          unread={{ count: 120, label: '읽지 않은 메시지 120개' }}
          onSelect={fn()}
        />
      </List>
    </Page>
  ),
};

export const ScrollButton: Story = {
  name: 'ScrollToBottom',
  render: () => (
    <Page>
      <Specimen name="새 메시지: 없음, 3개, 100개 이상" className="gap-6 pt-4">
        <ScrollToBottom label="맨 아래로" onClick={fn()} />
        <ScrollToBottom label="맨 아래로, 새 메시지 3개" count={3} onClick={fn()} />
        <ScrollToBottom label="맨 아래로, 새 메시지 120개" count={120} onClick={fn()} />
      </Specimen>
    </Page>
  ),
};
