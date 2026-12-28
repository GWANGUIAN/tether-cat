import {
  CaretDownIcon,
  FolderIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Accordion,
  AccordionItem,
  ApprovalCard,
  Banner,
  Button,
  ChatHeader,
  ChoiceChips,
  Composer,
  EmptyState,
  FilesCard,
  IconButton,
  List,
  Markdown,
  Mascot,
  MessageBubble,
  MessageGroup,
  NoticeCard,
  PlanList,
  QuestionCard,
  ReportCard,
  RoomListItem,
  RunCard,
  RunTimeline,
  ScrollToBottom,
  SecretInputCard,
  Sheet,
  SheetContent,
  type ComposerProps,
  type MascotState,
  type ReportSection,
  type TimelineItem,
} from '@tethercat/ui';
import { useState, type ReactNode } from 'react';
import { expect, fn, screen, userEvent } from 'storybook/test';
import { phoneGlobals } from '../environment.js';
import {
  composerLabels,
  copy,
  markdownLabels,
  planLabels,
  questionLabels,
  reportLabels,
  secretLabels,
  showMore,
  statusLabels,
} from '../labels.js';

/** 실제 앱처럼 조합한 화면입니다. 사람, 번호, 주소는 모두 지어낸 것입니다. */
const meta = {
  title: '화면 예시/에이전트',
  globals: phoneGlobals,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function ChatScreen({
  title,
  state,
  statusText,
  children,
  composer,
  banner,
}: {
  title: string;
  state: MascotState;
  statusText: string;
  children: ReactNode;
  composer?: Partial<ComposerProps>;
  banner?: ReactNode;
}) {
  const [value, setValue] = useState(composer?.value ?? '');
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <ChatHeader
        title={title}
        state={state}
        statusText={statusText}
        leading={<IconButton label="대화 목록" icon={<ListIcon />} />}
        trailing={<IconButton label="대화 검색" icon={<MagnifyingGlassIcon />} />}
      />
      {banner}
      <div className="flex flex-1 flex-col gap-5 px-4 pt-3 pb-6">{children}</div>
      <div className="sticky bottom-0 z-10 bg-bg/90 px-3 pt-1 pb-3 backdrop-blur-md">
        <Composer
          labels={composerLabels}
          onAttach={fn()}
          voice={{ listening: false, onToggle: fn() }}
          onSend={fn()}
          {...composer}
          value={value}
          onValueChange={setValue}
        />
      </div>
    </main>
  );
}

function Mine({ children, time }: { children: string; time?: string }) {
  return (
    <MessageGroup from="user" label="내가 보냄" {...(time !== undefined && { time })}>
      <MessageBubble from="user">{children}</MessageBubble>
    </MessageGroup>
  );
}

function Answer({ children, time }: { children: ReactNode; time?: string }) {
  return (
    <MessageGroup from="assistant" label="테더캣의 답변" {...(time !== undefined && { time })}>
      {children}
    </MessageGroup>
  );
}

function AnswerText({ children, streaming = false }: { children: string; streaming?: boolean }) {
  return (
    <MessageBubble from="assistant" streaming={streaming}>
      <Markdown labels={markdownLabels} copy={copy} streaming={streaming}>
        {children}
      </Markdown>
    </MessageBubble>
  );
}

const sections: ReportSection[] = [
  {
    heading: '회원증 재발급',
    status: '접수 완료',
    facts: [
      { label: '접수번호', value: 'LIB-2026-01234', copyable: true },
      { label: '수수료', value: '2,000원', emphasis: true },
      { label: '받는 곳', value: '중앙 도서관 1층' },
      { label: '찾는 날', value: '12월 31일부터' },
    ],
  },
  {
    heading: '빌린 책',
    status: '2권 연장',
    facts: [
      { label: '고양이의 하루', value: '1월 11일까지' },
      { label: '바다 산책', value: '1월 11일까지' },
    ],
    notes: ['다른 사람이 예약한 책이 없어 두 권 모두 연장했습니다.'],
  },
];

const timeline: TimelineItem[] = [
  {
    type: 'group',
    id: 'prepare',
    label: '준비',
    meta: '50단계',
    status: 'done',
    children: Array.from({ length: 50 }, (_, index) => ({
      type: 'step',
      id: `p${String(index)}`,
      kind: 'browser',
      label: `안내 페이지 ${String(index + 1)}번째 항목을 읽었습니다`,
      status: 'done',
    })),
  },
  {
    type: 'report',
    id: 'r1',
    content: '재발급에는 본인 확인이 필요합니다. 로그인부터 하겠습니다.',
  },
  { type: 'step', id: 's1', kind: 'browser', label: '도서관에 로그인했습니다', status: 'done' },
  {
    type: 'step',
    id: 's2',
    kind: 'browser',
    label: '신청서를 채웠습니다',
    detail: '저장된 주소를 그대로 썼습니다',
    status: 'done',
  },
  { type: 'report', id: 'r2', content: '신청을 마쳤습니다. 빌린 책도 확인하겠습니다.' },
  {
    type: 'group',
    id: 'books',
    label: '빌린 책 연장',
    meta: '12단계',
    status: 'done',
    children: [
      { type: 'step', id: 'b1', kind: 'browser', label: '두 권을 연장했습니다', status: 'done' },
    ],
  },
];

function ResultSheet({ openSteps = false }: { openSteps?: boolean }) {
  return (
    <main className="min-h-dvh">
      <h1 className="sr-only">도서관 업무</h1>
      <Sheet defaultOpen>
        <SheetContent
          title="도서관 업무"
          description="완료 · 1일 전"
          closeLabel="닫기"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
          }}
        >
          <div className="flex flex-col gap-3">
            <Accordion type="single" collapsible {...(openSteps && { defaultValue: 'steps' })}>
              <AccordionItem value="steps" title="과정 보기" meta="68단계 · 17분 51초">
                <RunTimeline label="작업 과정" items={timeline} statusLabels={statusLabels} />
              </AccordionItem>
            </Accordion>
            {!openSteps && (
              <>
                <ReportCard
                  status="success"
                  statusLabel="완료"
                  title="회원증을 신청하고 책 두 권을 연장했습니다"
                  sections={sections}
                  labels={reportLabels}
                  copy={copy}
                  defaultExpanded
                />
                <NoticeCard tone="warning" title="신분증을 가져가세요">
                  회원증은 본인만 찾을 수 있습니다.
                </NoticeCard>
                <FilesCard
                  label="만든 파일"
                  labels={showMore}
                  onOpen={fn()}
                  files={[
                    {
                      id: '1',
                      name: '접수증.pdf',
                      mime: 'application/pdf',
                      description: '182KB',
                    },
                  ]}
                />
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </main>
  );
}

export const ResultDetail: Story = {
  name: 'A. 작업 결과 상세',
  render: () => <ResultSheet />,
};

export const Process: Story = {
  name: 'B. 작업 과정',
  render: () => <ResultSheet openSteps />,
  play: async () => {
    await userEvent.click(await screen.findByRole('button', { name: /빌린 책 연장/ }));
    await expect(screen.getByText(/두 권을 연장했습니다/)).toBeInTheDocument();
  },
};

export const Chat: Story = {
  name: 'C. 채팅',
  render: () => (
    <ChatScreen
      title="도서관 업무"
      state="working"
      statusText="빌린 책을 확인하는 중"
      composer={{ run: { stopping: false, onStop: fn(), onSendNow: fn() } }}
    >
      <Mine time="오후 2:14">도서관 회원증을 잃어버렸어. 재발급 신청해 줘.</Mine>
      <Answer>
        <AnswerText>중앙 도서관 회원증을 **재발급** 신청하겠습니다.</AnswerText>
        <AnswerText>신청하는 김에 빌린 책의 반납일도 확인할까요?</AnswerText>
      </Answer>
      <Mine>응, 연장할 수 있으면 연장해 줘.</Mine>
      <Answer>
        <RunCard
          state="running"
          stateLabel="작업 중"
          title="빌린 책을 확인하는 중"
          elapsed="2분 8초"
          steps="31단계"
          onOpen={fn()}
        />
        <PlanList
          label="작업 계획"
          className="px-4"
          statusLabels={planLabels}
          items={[
            { text: '회원증 재발급 신청', status: 'completed' },
            { text: '빌린 책 연장', status: 'in_progress' },
            { text: '결과 정리', status: 'pending' },
          ]}
        />
        <AnswerText streaming>회원증 신청은 끝났습니다. 빌린 책은 두 권이고 **반납일은</AnswerText>
      </Answer>
      <div className="sticky bottom-22 mt-auto flex justify-center">
        <ScrollToBottom label="맨 아래로, 새 메시지 2개" count={2} onClick={fn()} />
      </div>
    </ChatScreen>
  ),
};

export const Comparison: Story = {
  name: 'D. 비교표가 있는 답변',
  render: () => (
    <ChatScreen title="저장 공간 고르기" state="done" statusText="작업을 마쳤습니다">
      <Mine>사진 저장 공간 요금제를 비교해 줘. 지금 150GB 정도 써.</Mine>
      <Answer time="오후 3:20">
        <MessageBubble from="assistant">
          <Markdown labels={markdownLabels}>
            {`## ☁️ 200GB면 충분합니다

지금 쓰는 양에 1년 치 여유가 있고, 2TB보다 매달 **8,200원** 적게 냅니다.

| | 200GB | 2TB |
|---|---:|---:|
| 월 요금 | 3,700원 | 11,900원 |
| 남는 용량 | 50GB | 1.8TB |
| 가족 공유 | 5명 | 5명 |`}
          </Markdown>
          <NoticeCard tone="warning" title="지금 요금제는 1월 2일에 갱신됩니다" className="mt-3">
            그 전에 바꿔야 한 달 요금을 아낄 수 있습니다.
          </NoticeCard>
        </MessageBubble>
        <ChoiceChips
          className="mt-2"
          prompt="이어서 할까요?"
          onChoose={fn()}
          options={[
            { id: 'change', label: '200GB로 바꾸기' },
            { id: 'clean', label: '큰 파일 찾기' },
          ]}
        />
      </Answer>
    </ChatScreen>
  ),
};

export const Approval: Story = {
  name: '승인 요청',
  render: () => (
    <ChatScreen title="회의록 요약" state="waiting" statusText="승인을 기다리는 중">
      <Mine>회의록을 정리해서 팀에 메일로 보내 줘.</Mine>
      <Answer>
        <AnswerText>요약을 마쳤습니다. 보내기 전에 확인해 주세요.</AnswerText>
        <ApprovalCard
          risk="send"
          riskLabel="메일 보내기"
          title="회의록 요약을 보낼까요?"
          facts={[
            { label: '받는 사람', value: 'team@example.com', emphasis: true },
            { label: '제목', value: '12월 4주 회의 요약' },
          ]}
          body={
            '안녕하세요.\n이번 주에 결정된 일을 정리해 보냅니다.\n\n1. 새 일정은 1월 5일에 시작합니다.\n2. 발표 자료는 금요일까지 모읍니다.'
          }
          state="pending"
          statusText="9분 안에 답해 주세요"
          labels={{ allow: '보내기', deny: '거절' }}
          onAllow={fn()}
          onDeny={fn()}
        />
      </Answer>
    </ChatScreen>
  ),
};

export const SecretInput: Story = {
  name: '로그인 입력',
  render: () => (
    <ChatScreen title="도서관 업무" state="waiting" statusText="로그인을 기다리는 중">
      <Mine>도서관 회원증을 재발급해 줘.</Mine>
      <Answer>
        <SecretInputCard
          eyebrow="로그인 정보"
          host="library.example"
          reason="회원증을 신청하려면 로그인해야 합니다."
          fields={[
            { name: 'email', label: '이메일', kind: 'text' },
            { name: 'password', label: '비밀번호', kind: 'password' },
          ]}
          state="pending"
          statusText="암호화해서 내 PC로만 보내고 저장하지 않습니다"
          labels={secretLabels}
          onSubmit={() => undefined}
          onCancel={fn()}
        />
      </Answer>
    </ChatScreen>
  ),
};

export const Question: Story = {
  name: '질문',
  render: () => (
    <ChatScreen title="회의록 요약" state="waiting" statusText="답을 기다리는 중">
      <Mine>회의록을 한 장으로 정리해 줘.</Mine>
      <Answer>
        <QuestionCard
          eyebrow="질문"
          title="형식을 정해 주세요"
          questions={[
            {
              id: 'format',
              text: '어떤 형식으로 만들까요?',
              multiSelect: false,
              allowText: true,
              options: [
                { label: 'PDF', description: '인쇄하기 좋습니다' },
                { label: '워드 문서', description: '나중에 고칠 수 있습니다' },
              ],
            },
          ]}
          state="pending"
          statusText="답할 때까지 작업이 멈춰 있습니다"
          labels={questionLabels}
          onSubmit={fn()}
        />
      </Answer>
    </ChatScreen>
  ),
};

export const Failure: Story = {
  name: '오류',
  render: () => (
    <ChatScreen title="영화 예매" state="error" statusText="작업이 멈췄습니다">
      <Mine>내일 저녁 영화 두 자리 예매해 줘.</Mine>
      <Answer>
        <RunCard
          state="failed"
          stateLabel="실패"
          title="Chrome을 열지 못했습니다"
          elapsed="8초"
          steps="2단계"
          onOpen={fn()}
        />
        <Banner
          tone="danger"
          title="PC의 Chrome을 확인해 주세요"
          action={
            <Button size="sm" variant="secondary">
              다시 시도
            </Button>
          }
        >
          업데이트하는 중이면 끝난 뒤에 다시 시도해 주세요.
        </Banner>
      </Answer>
    </ChatScreen>
  ),
};

export const Offline: Story = {
  name: '오프라인',
  render: () => (
    <ChatScreen
      title="회의록 요약"
      state="offline"
      statusText="마지막 접속 오후 1:50"
      banner={
        <output className="block bg-surface-strong px-4 py-1.5 text-center text-caption">
          PC와 연결이 끊겼습니다. 다시 연결하는 중입니다.
        </output>
      }
      composer={{ hint: { kind: 'offline', text: 'PC와 연결되면 보냅니다.' } }}
    >
      <Answer>
        <ApprovalCard
          risk="send"
          riskLabel="메일 보내기"
          title="회의록 요약을 보낼까요?"
          facts={[{ label: '받는 사람', value: 'team@example.com', emphasis: true }]}
          state="checking"
          statusText="PC와 연결되면 답할 수 있습니다"
          labels={{ allow: '보내기', deny: '거절' }}
          onAllow={fn()}
          onDeny={fn()}
        />
      </Answer>
      <MessageGroup from="user" label="내가 보냄">
        <MessageBubble from="user" delivery={{ status: 'queued', text: '연결되면 보냅니다' }}>
          참석자 이름도 넣어 줘.
        </MessageBubble>
      </MessageGroup>
    </ChatScreen>
  ),
};

export const EmptyRoom: Story = {
  name: '새 채팅',
  render: () => (
    <ChatScreen
      title="새 대화"
      state="idle"
      statusText="거실 PC와 연결됨"
      composer={{
        above: (
          <div className="flex flex-wrap gap-1.5 px-1">
            <Button size="sm" variant="secondary" icon={<FolderIcon />}>
              폴더 없음 <CaretDownIcon aria-hidden className="ml-1 inline size-3.5" />
            </Button>
            <Button size="sm" variant="secondary" icon={<ShieldCheckIcon />}>
              확인 후 진행 <CaretDownIcon aria-hidden className="ml-1 inline size-3.5" />
            </Button>
          </div>
        ),
      }}
    >
      <EmptyState
        className="my-auto"
        image={<Mascot pose="hello" size={168} />}
        title="무엇을 도와드릴까요?"
        description="PC에서 할 일을 편하게 적어 주세요."
      />
    </ChatScreen>
  ),
};

function RoomsScreen({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pb-6">
      <header className="flex items-center gap-2 pt-5 pb-3">
        <h1 className="min-w-0 flex-1 text-display font-bold">채팅</h1>
        <IconButton label="대화 검색" icon={<MagnifyingGlassIcon />} />
        <IconButton label="새 대화" variant="primary" icon={<PlusIcon weight="bold" />} />
      </header>
      {children}
    </main>
  );
}

export const Rooms: Story = {
  name: '채팅방 목록',
  render: () => (
    <RoomsScreen>
      <h2 className="px-1 pt-2 text-caption font-medium text-text-muted">진행 중</h2>
      <List className="-mx-2">
        <RoomListItem
          title="회의록 요약"
          preview="회의록 요약을 보낼까요?"
          time="오후 2:14"
          activity={{ state: 'waiting', label: '승인 필요' }}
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
      </List>
      <h2 className="px-1 pt-4 text-caption font-medium text-text-muted">최근</h2>
      <List className="-mx-2">
        <RoomListItem
          title="장보기 목록"
          preview="우유와 달걀을 추가했습니다."
          time="오전 9:02"
          pinnedLabel="고정됨"
          onSelect={fn()}
        />
        <RoomListItem
          title="저장 공간 고르기"
          preview="200GB면 충분합니다. 지금 쓰는 양에 1년 치 여유가 있고, 2TB보다 매달 8,200원 적게 냅니다. 갱신일 전에 바꾸는 편이 좋습니다."
          time="어제"
          unread={{ count: 2, label: '읽지 않은 메시지 2개' }}
          onSelect={fn()}
        />
        <RoomListItem
          title="도서관 업무"
          preview="회원증을 신청하고 책 두 권을 연장했습니다."
          time="어제"
          onSelect={fn()}
        />
      </List>
    </RoomsScreen>
  ),
};

export const NoRooms: Story = {
  name: '빈 채팅방 목록',
  render: () => (
    <RoomsScreen>
      <EmptyState
        className="my-auto"
        image={<Mascot pose="empty-chat" size={168} />}
        title="아직 대화가 없습니다"
        description="첫 번째 할 일을 맡겨 보세요."
        action={<Button icon={<PlusIcon weight="bold" />}>새 대화</Button>}
      />
    </RoomsScreen>
  ),
};
