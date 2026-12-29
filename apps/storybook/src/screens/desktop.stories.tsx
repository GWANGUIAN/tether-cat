import {
  BrowserIcon,
  CaretDownIcon,
  CloudIcon,
  DeviceMobileIcon,
  DotsThreeIcon,
  FolderIcon,
  GearSixIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  NotePencilIcon,
  PlugsIcon,
  PulseIcon,
  ShieldCheckIcon,
  SidebarSimpleIcon,
  SquareIcon,
  TrayArrowDownIcon,
  XIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ApprovalCard,
  Avatar,
  Badge,
  Button,
  ClaudeIcon,
  cn,
  Composer,
  type ComposerProps,
  DiffView,
  IconButton,
  List,
  ListItem,
  Markdown,
  Mascot,
  MessageBubble,
  MessageGroup,
  PlanList,
  RoomRow,
  RunCard,
  RunTimeline,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@tethercat/ui';
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { fn } from 'storybook/test';
import { windowGlobals } from '../environment.js';
import {
  composerLabels,
  copy,
  markdownLabels,
  planLabels,
  showMore,
  statusLabels,
} from '../labels.js';

/** PC 앱의 화면입니다. 창 폭에 따라 배치가 바뀝니다. 사람, 폴더, 내용은 모두 지어낸 것입니다. */
const meta = {
  title: '화면 예시/PC',
  globals: windowGlobals,
  decorators: [
    (Story) => (
      <Compact>
        <Story />
      </Compact>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** 메뉴와 대화상자는 `body`에 놓이므로 문서 전체에 적용합니다. */
function Compact({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    document.documentElement.dataset['density'] = 'compact';
    return () => {
      delete document.documentElement.dataset['density'];
    };
  }, []);
  return children;
}

function Window({
  children,
  list = 'auto',
  detail,
  selected,
}: {
  children: ReactNode;
  /** `overlay`는 좁은 창에서 목록 버튼을 눌러 겹쳐 연 상태입니다. */
  list?: 'auto' | 'overlay';
  detail?: ReactNode;
  selected?: string;
}) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <header className="flex h-10 shrink-0 items-center bg-surface pl-1.5">
        <IconButton size="sm" label="채팅 목록 접기" icon={<SidebarSimpleIcon />} />
        <Mascot pose="face" size={20} className="ml-1.5" />
        <span className="pl-2 text-caption font-bold">테더캣</span>
        <span aria-hidden className="ml-auto flex h-full text-text-muted">
          {[TrayArrowDownIcon, MinusIcon, SquareIcon, XIcon].map((Icon, index) => (
            <span key={index} className="grid w-11.5 place-items-center">
              <Icon className="size-4" />
            </span>
          ))}
        </span>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <RoomList {...(selected !== undefined && { selected })} className="max-[839px]:hidden" />
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
        {detail !== undefined && (
          <aside
            aria-label="작업 상세"
            className={cn(
              'flex w-90 shrink-0 flex-col border-l border-line bg-bg',
              'max-[1199px]:absolute max-[1199px]:inset-y-0 max-[1199px]:right-0 max-[1199px]:z-20 max-[1199px]:shadow-float',
            )}
          >
            {detail}
          </aside>
        )}
        {list === 'overlay' && (
          <>
            <div aria-hidden className="absolute inset-0 z-20 bg-scrim" />
            <RoomList
              {...(selected !== undefined && { selected })}
              className="absolute inset-y-0 left-0 z-20 shadow-float"
            />
          </>
        )}
      </div>
    </div>
  );
}

const rooms = [
  {
    name: '고정',
    items: [{ title: '주간 회의 정리', time: '어제', folder: '회의' }],
  },
  {
    name: '진행 중',
    items: [
      {
        title: '블로그 글 맞춤법 고치기',
        time: '오후 2:14',
        folder: '블로그',
        activity: { state: 'waiting', label: '확인을 기다려요' },
      },
      {
        title: '여행 사진 정리',
        time: '오후 1:50',
        folder: '사진',
        activity: { state: 'working', label: '작업 중' },
      },
    ],
  },
  {
    name: '최근',
    items: [
      { title: '저장 공간 요금제 비교', time: '오전 9:02', unread: 2 },
      { title: '도서관 회원증 재발급', time: '어제' },
      { title: '가계부 12월 지출 분류', time: '어제', folder: '가계부' },
      { title: '발표 자료 목차 만들기', time: '12월 26일', folder: '발표' },
      { title: '영화 예매', time: '12월 24일' },
      { title: '이력서 영어로 옮기기', time: '12월 23일', folder: '문서' },
      { title: '장보기 목록', time: '12월 22일' },
    ],
  },
] as const;

function RoomList({ selected, className }: { selected?: string; className?: string }) {
  return (
    <nav aria-label="채팅" className={cn('flex w-70 shrink-0 flex-col bg-surface', className)}>
      <div className="flex flex-col gap-0.5 px-2 pt-1 pb-2">
        <SideButton icon={<NotePencilIcon />} shortcut="Ctrl+N" selected={selected === undefined}>
          새 채팅
        </SideButton>
        <SideButton icon={<MagnifyingGlassIcon />} shortcut="Ctrl+K">
          검색
        </SideButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {rooms.map(({ name, items }) => (
          <section key={name} className="pt-2">
            <h2 className="px-2.5 py-1 text-caption font-medium text-text-muted">{name}</h2>
            <ul className="flex flex-col gap-px">
              {items.map((room) => (
                <RoomRow
                  key={room.title}
                  title={room.title}
                  time={room.time}
                  folder={'folder' in room ? room.folder : undefined}
                  activity={'activity' in room ? room.activity : undefined}
                  unread={
                    'unread' in room
                      ? { count: room.unread, label: `읽지 않은 메시지 ${String(room.unread)}개` }
                      : undefined
                  }
                  selected={room.title === selected}
                  onSelect={fn()}
                  action={
                    <IconButton size="sm" label={`${room.title} 메뉴`} icon={<DotsThreeIcon />} />
                  }
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="flex items-center gap-1 border-t border-line p-2">
        <button
          type="button"
          className="focus-ring flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-sm px-2.5 text-left text-caption hover:bg-surface-strong"
        >
          <span aria-hidden className="mx-1 size-2 shrink-0 rounded-full bg-success" />
          <span className="truncate">폰과 연결됨</span>
        </button>
        <IconButton size="sm" label="설정" icon={<GearSixIcon />} />
      </div>
    </nav>
  );
}

function SideButton({
  icon,
  shortcut,
  selected = false,
  children,
}: {
  icon: ReactNode;
  shortcut: string;
  selected?: boolean;
  children: string;
}) {
  return (
    <button
      type="button"
      className={cn(
        'focus-ring flex min-h-9 items-center gap-2.5 rounded-sm px-2.5 text-left text-label font-medium [&>svg]:size-4.5',
        selected ? 'bg-primary-soft text-primary-strong' : 'hover:bg-surface-strong',
      )}
    >
      {icon}
      <span className="flex-1">{children}</span>
      <kbd className="font-sans text-caption font-normal text-text-muted">{shortcut}</kbd>
    </button>
  );
}

function RoomHeader({ title, folder, status }: { title: string; folder: string; status: string }) {
  return (
    <header className="flex min-h-13 shrink-0 items-center gap-2 py-2 pr-3 pl-5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
        <h1 className="min-w-0 text-body leading-snug font-bold">{title}</h1>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-caption text-text-muted">
          <span className="flex shrink-0 items-center gap-1">
            <FolderIcon aria-hidden weight="fill" className="size-3.5" />
            {folder}
          </span>
          <span aria-hidden>·</span>
          <output>{status}</output>
        </span>
      </div>
      <IconButton
        size="sm"
        label="작업 상세 열기"
        icon={<SidebarSimpleIcon className="-scale-x-100" />}
      />
      <IconButton size="sm" label="채팅 메뉴" icon={<DotsThreeIcon weight="bold" />} />
    </header>
  );
}

/** 글은 760px을 넘지 않고, 창이 넓어지면 가운데에 놓입니다. */
const columnClass = 'mx-auto w-full max-w-190 px-5';

function Conversation({
  children,
  composer,
}: {
  children: ReactNode;
  composer?: Partial<ComposerProps>;
}) {
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
        <div className={cn(columnClass, 'flex flex-col gap-5 pt-3 pb-6')}>{children}</div>
      </div>
      <div className={cn(columnClass, 'pb-4')}>
        <DesktopComposer {...composer} />
      </div>
    </>
  );
}

function DesktopComposer(props: Partial<ComposerProps>) {
  const [value, setValue] = useState(props.value ?? '');
  return (
    <Composer
      labels={{ ...composerLabels, placeholder: '할 일을 적어 주세요', sendOptions: '보내는 방법' }}
      onAttach={fn()}
      onSend={fn()}
      sendOnEnter
      {...props}
      value={value}
      onValueChange={setValue}
    />
  );
}

function Mine({ children }: { children: string }) {
  return (
    <MessageGroup from="user" label="내가 보냄">
      <MessageBubble from="user" delivery={{ status: 'delivered', text: '오후 2:12' }}>
        {children}
      </MessageBubble>
    </MessageGroup>
  );
}

function AnswerText({ children }: { children: string }) {
  return (
    <MessageBubble from="assistant">
      <Markdown labels={markdownLabels} copy={copy}>
        {children}
      </Markdown>
    </MessageBubble>
  );
}

const lines = [
  { kind: 'context', number: 11, text: '비 오는 날에는 창가에 앉아 책을 읽는다.' },
  { kind: 'removed', number: 12, text: '고양이는 몇일째 창밖만 본다.' },
  { kind: 'added', number: 12, text: '고양이는 며칠째 창밖만 본다.' },
  { kind: 'removed', number: 13, text: '봄이 오면 같이 산책을 가야 겠다.' },
  { kind: 'added', number: 13, text: '봄이 오면 같이 산책을 가야겠다.' },
] as const;

function WorkingChat() {
  return (
    <>
      <RoomHeader title="블로그 글 맞춤법 고치기" folder="블로그" status="확인을 기다리는 중" />
      <Conversation
        composer={{
          value: '제목도 함께 봐 줘',
          run: { stopping: false, onStop: fn(), onSendNow: fn() },
        }}
      >
        <Mine>창가의 고양이 글에서 맞춤법을 확인하고 틀린 곳을 고쳐 줘.</Mine>
        <MessageGroup from="assistant" label="테더캣의 답변">
          <AnswerText>
            {`글을 모두 읽었습니다. 고칠 곳은 **두 곳**입니다.

| 지금 | 고친 뒤 | 이유 |
|---|---|---|
| 몇일째 | 며칠째 | '몇일'은 쓰지 않는 말입니다 |
| 가야 겠다 | 가야겠다 | '-겠-'은 붙여 씁니다 |

뜻이 달라지는 곳은 없습니다. 아래 내용으로 고쳐도 될까요?`}
          </AnswerText>
          <RunCard
            state="waiting"
            stateLabel="확인 필요"
            title="창가의-고양이.md 고치기"
            elapsed="42초"
            steps="6단계"
            onOpen={fn()}
          />
          <ApprovalCard
            risk="edit"
            riskLabel="파일 수정"
            title="창가의-고양이.md를 고칠까요?"
            state="pending"
            statusText="오후 2:24까지 답해 주세요"
            labels={{ allow: '고치기', deny: '거절' }}
            onAllow={fn()}
            onDeny={fn()}
            actions={[
              { label: '이번 작업 동안 이 폴더의 편집 허용', onSelect: fn() },
              { label: '거절하고 지시하기', onSelect: fn() },
            ]}
          >
            <DiffView
              path="글/창가의-고양이.md"
              change="modified"
              changeLabel="수정"
              additions={2}
              deletions={2}
              hunks={[{ lines }]}
              labels={showMore}
            />
          </ApprovalCard>
        </MessageGroup>
      </Conversation>
    </>
  );
}

function RunPanel() {
  return (
    <>
      <header className="flex h-13 shrink-0 items-center gap-2 pr-3 pl-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-label leading-snug font-bold">작업 상세</h2>
          <p className="text-caption leading-snug text-text-muted">확인 필요 · 6단계 · 42초</p>
        </div>
        <IconButton size="sm" label="작업 상세 닫기" icon={<XIcon weight="bold" />} />
      </header>
      <Tabs defaultValue="process" className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">
        <TabsList className="w-full" data-allow-scroll-x>
          <TabsTrigger value="process">과정</TabsTrigger>
          <TabsTrigger value="result">결과</TabsTrigger>
          <TabsTrigger value="changes">바뀐 파일</TabsTrigger>
        </TabsList>
        <TabsContent value="process" className="flex flex-col gap-4">
          <PlanList
            label="할 일"
            statusLabels={planLabels}
            items={[
              { text: '글 읽기', status: 'completed' },
              { text: '맞춤법 확인', status: 'completed' },
              { text: '틀린 곳 고치기', status: 'in_progress' },
            ]}
          />
          <RunTimeline
            label="작업 과정"
            statusLabels={statusLabels}
            items={[
              { type: 'step', id: '1', kind: 'file', label: '폴더를 살펴봤습니다', status: 'done' },
              {
                type: 'step',
                id: '2',
                kind: 'file',
                label: '창가의-고양이.md를 읽었습니다',
                status: 'done',
              },
              { type: 'report', id: '3', content: '고칠 곳 두 곳을 찾았습니다.' },
              {
                type: 'step',
                id: '4',
                kind: 'file',
                label: '창가의-고양이.md를 고치는 중',
                detail: '확인을 기다립니다',
                status: 'running',
              },
            ]}
          />
        </TabsContent>
        <TabsContent value="result">아직 결과가 없어요.</TabsContent>
        <TabsContent value="changes">아직 바뀐 파일이 없어요.</TabsContent>
      </Tabs>
    </>
  );
}

export const Chat: Story = {
  name: '채팅과 승인',
  render: () => (
    <Window selected="블로그 글 맞춤법 고치기">
      <WorkingChat />
    </Window>
  ),
};

export const RunDetail: Story = {
  name: '작업 상세',
  render: () => (
    <Window selected="블로그 글 맞춤법 고치기" detail={<RunPanel />}>
      <WorkingChat />
    </Window>
  ),
};

export const RoomsOpen: Story = {
  name: '좁은 창에서 연 목록',
  globals: { viewport: { value: 'windowSmall' } },
  render: () => (
    <Window selected="블로그 글 맞춤법 고치기" list="overlay">
      <WorkingChat />
    </Window>
  ),
};

function Choice({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <Button size="sm" variant="ghost" icon={icon} className="font-medium text-text-muted">
      {children}
      <CaretDownIcon weight="bold" aria-hidden className="ml-1 inline size-3" />
    </Button>
  );
}

export const NewChat: Story = {
  name: '새 채팅',
  render: () => (
    <Window>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={cn(columnClass, 'flex min-h-full flex-col justify-center gap-5 pt-6 pb-20')}
        >
          <div className="flex flex-col items-center gap-1 text-center">
            <Mascot pose="hello" size={132} />
            <h1 className="text-display font-bold">무엇을 도와드릴까요?</h1>
          </div>
          <DesktopComposer
            above={
              <div className="flex flex-wrap justify-center gap-1">
                <Choice icon={<FolderIcon weight="fill" />}>블로그</Choice>
                <Choice icon={<ShieldCheckIcon weight="fill" />}>확인 후 실행</Choice>
                <Choice icon={<ClaudeIcon />}>기본 모델</Choice>
                <Choice icon={<PlugsIcon weight="fill" />}>연동 없이</Choice>
              </div>
            }
          />
        </div>
      </div>
    </Window>
  ),
};

const settingsPages = [
  { name: '상태', Icon: PulseIcon },
  { name: '폰', Icon: DeviceMobileIcon },
  { name: '폴더', Icon: FolderIcon },
  { name: '연동', Icon: PlugsIcon },
  { name: '설정', Icon: GearSixIcon },
] as const;

export const Settings: Story = {
  name: '설정 창',
  render: () => (
    <>
      <div inert>
        <Window selected="블로그 글 맞춤법 고치기">
          <WorkingChat />
        </Window>
      </div>
      <div className="fixed inset-x-0 top-10 bottom-0 z-40 grid place-items-center bg-scrim p-4 backdrop-blur-sm">
        <section
          aria-label="설정"
          className="squircle flex h-full max-h-160 w-full max-w-220 overflow-hidden rounded-sheet bg-elevated shadow-float"
        >
          <nav
            aria-label="설정 메뉴"
            className="flex w-46 shrink-0 flex-col gap-0.5 bg-surface p-3"
          >
            {settingsPages.map(({ name, Icon }) => (
              <button
                key={name}
                type="button"
                className={cn(
                  'focus-ring flex min-h-9 items-center gap-2.5 rounded-sm px-2.5 text-left text-label font-medium',
                  name === '상태'
                    ? 'bg-primary-soft text-primary-strong'
                    : 'text-text-muted hover:bg-surface-strong',
                )}
                {...(name === '상태' && { 'aria-current': 'page' })}
              >
                <Icon
                  aria-hidden
                  weight={name === '상태' ? 'fill' : 'regular'}
                  className="size-4.5"
                />
                {name}
              </button>
            ))}
          </nav>
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-15 shrink-0 items-center pr-4 pl-7">
              <h2 className="flex-1 text-title font-bold">상태</h2>
              <IconButton label="설정 닫기" icon={<XIcon weight="bold" />} />
            </header>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-7 pb-7">
              <section className="squircle flex items-center gap-5 rounded-card bg-surface px-6 py-4">
                <Mascot pose="hello" size={84} />
                <div>
                  <p className="text-title font-bold">준비됐어요</p>
                  <p className="text-label text-text-muted">거실 PC</p>
                </div>
              </section>
              <List variant="card" aria-label="연결 상태">
                <StatusRow
                  icon={<CloudIcon weight="fill" />}
                  title="중계 서버"
                  detail="폰에서 이 PC로 접속할 수 있어요"
                  status="연결됨"
                />
                <StatusRow
                  icon={<ClaudeIcon />}
                  title="Claude"
                  detail="Pro 구독으로 로그인했어요"
                  status="로그인됨"
                  action="로그아웃"
                />
                <StatusRow
                  icon={<BrowserIcon weight="fill" />}
                  title="브라우저"
                  detail="작업할 때 평소 쓰는 창과 별도로 전용 Chrome을 엽니다."
                  status="사용 가능"
                />
              </List>
            </div>
          </div>
        </section>
      </div>
    </>
  ),
};

function StatusRow({
  icon,
  title,
  detail,
  status,
  action,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  status: string;
  action?: string;
}) {
  return (
    <ListItem
      title={title}
      leading={<Avatar alt="" tone="primary" fallback={icon} />}
      description={
        <span className="flex flex-col items-start gap-1">
          <span>{detail}</span>
          <Badge tone="success" dot>
            {status}
          </Badge>
        </span>
      }
      {...(action !== undefined && {
        trailing: (
          <Button size="sm" variant="secondary">
            {action}
          </Button>
        ),
      })}
    />
  );
}
