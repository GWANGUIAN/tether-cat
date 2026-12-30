import {
  ArrowLeftIcon,
  CaretDownIcon,
  ChatCircleIcon,
  ClockIcon,
  DesktopTowerIcon,
  DotsThreeVerticalIcon,
  FolderIcon,
  GearSixIcon,
  IdentificationCardIcon,
  MagnifyingGlassIcon,
  NotePencilIcon,
  PencilSimpleIcon,
  PlugsIcon,
  PlusIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AlertDialog,
  AlertDialogContent,
  Button,
  ChatHeader,
  cn,
  Composer,
  DeviceTile,
  Dialog,
  DialogContent,
  EmptyState,
  IconButton,
  List,
  ListItem,
  Mascot,
  MessageBubble,
  MessageGroup,
  PcListItem,
  PcNameForm,
  type PcState,
  PcSwitcher,
  RoomListItem,
  Select,
  Sheet,
  SheetContent,
  Switch,
  TextField,
} from '@tethercat/ui';
import { type ReactNode, useState } from 'react';
import { expect, fn, screen, userEvent, within } from 'storybook/test';
import { phoneGlobals, windowGlobals } from '../environment.js';
import { composerLabels } from '../labels.js';

/** 여러 PC를 쓰는 화면의 예시입니다. PC 이름을 누르면 실제로 바뀝니다. */
const meta = { title: '화면 예시/여러 PC', globals: phoneGlobals } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

interface Pc {
  id: string;
  name: string;
  state: PcState;
  statusText: string;
  waiting: number;
  rooms: readonly Room[];
}

interface Room {
  title: string;
  preview: string;
  time: string;
  folder?: string;
  activity?: { state: 'working' | 'waiting'; label: string };
}

const home: Pc = {
  id: 'home',
  name: '집 PC',
  state: 'online',
  statusText: '연결됨',
  waiting: 0,
  rooms: [
    {
      title: '여행 사진 정리',
      preview: '사진 248장 중 156장을 옮겼습니다.',
      time: '오후 2:14',
      folder: '사진',
      activity: { state: 'working', label: '작업 중' },
    },
    { title: '블로그 글 다듬기', preview: '맞춤법 12곳을 고쳤습니다.', time: '오전 11:02' },
    { title: '가계부 표 만들기', preview: '12월 지출을 분류했습니다.', time: '어제' },
  ],
};
const macbook: Pc = {
  id: 'macbook',
  name: '맥북',
  state: 'online',
  statusText: '연결됨',
  waiting: 2,
  rooms: [
    {
      title: '회의록 요약',
      preview: '메일을 보내도 될까요?',
      time: '오후 2:20',
      activity: { state: 'waiting', label: '확인 필요' },
    },
    {
      title: '발표 자료 초안',
      preview: '어떤 순서로 만들까요?',
      time: '오후 1:48',
      folder: '발표',
      activity: { state: 'waiting', label: '확인 필요' },
    },
  ],
};
const office: Pc = {
  id: 'office',
  name: '회사 PC',
  state: 'offline',
  statusText: '꺼져 있거나 인터넷이 끊김',
  waiting: 0,
  rooms: [{ title: '월간 보고서', preview: '표 3개를 새로 만들었습니다.', time: '12월 28일' }],
};
const studio: Pc = {
  id: 'studio',
  name: '2층 작업실에서 영상 편집할 때 쓰는 큰 컴퓨터',
  state: 'online',
  statusText: '작업 중 2',
  waiting: 0,
  rooms: [{ title: '자막 만들기', preview: '12분까지 받아 적었습니다.', time: '오후 2:01' }],
};
const old: Pc = {
  id: 'old',
  name: '거실 노트북',
  state: 'attention',
  statusText: '업데이트 필요',
  waiting: 0,
  rooms: [{ title: '레시피 모으기', preview: '레시피 8개를 정리했습니다.', time: '12월 20일' }],
};

const two = [home, macbook];
const five = [home, macbook, office, studio, old];
const MAX_PCS = 5;
const MAX_NAME = 30;

const tabs = [
  { id: 'chat', name: '채팅', Icon: ChatCircleIcon },
  { id: 'connectors', name: '연동', Icon: PlugsIcon },
  { id: 'settings', name: '설정', Icon: GearSixIcon },
] as const;
type Tab = (typeof tabs)[number]['id'];
type Opened = 'choose' | 'manage' | 'pc' | 'rename' | 'remove';

function Phone({
  pcs,
  start = pcs[0]?.id ?? '',
  startTab = 'chat',
  startOpened,
}: {
  pcs: readonly Pc[];
  start?: string;
  startTab?: Tab;
  startOpened?: Opened;
}) {
  const [currentId, setCurrentId] = useState(start);
  const [tab, setTab] = useState<Tab>(startTab);
  const [opened, setOpened] = useState(startOpened);
  const pc = pcs.find(({ id }) => id === currentId) ?? home;
  const isMany = pcs.length > 1;
  const waiting = pcs
    .filter(({ id }) => id !== pc.id)
    .reduce((sum, { waiting: count }) => sum + count, 0);
  const close = () => setOpened(undefined);
  return (
    <div className="flex h-dvh flex-col">
      {isMany ? (
        <PcSwitcher
          name={pc.name}
          actionLabel="PC 바꾸기"
          state={pc.state}
          statusText={pc.statusText}
          noticeable={pc.state !== 'online'}
          others={{ count: waiting, label: `다른 PC에 확인할 일 ${String(waiting)}개` }}
          onOpen={() => setOpened('choose')}
        />
      ) : (
        <div className="min-h-10" />
      )}
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <div className="flex items-start justify-between gap-2 pb-4">
          <h1 className="text-display font-bold">{tabs.find(({ id }) => id === tab)?.name}</h1>
          {tab === 'chat' && (
            <IconButton label="채팅 검색" icon={<MagnifyingGlassIcon weight="bold" />} />
          )}
        </div>
        {tab === 'chat' && <Rooms key={pc.id} rooms={pc.rooms} />}
        {tab === 'connectors' && (
          <p className="text-label text-text-muted">‘{pc.name}’에 연결한 연동이 보입니다.</p>
        )}
        {tab === 'settings' && <Settings pc={pc} count={pcs.length} onOpen={setOpened} />}
      </main>
      <TabBar current={tab} onSelect={setTab} />
      {opened === 'manage' && (
        <ManagePage pcs={pcs} onClose={close} onSelect={() => setOpened('pc')} />
      )}
      <Sheet open={opened === 'choose'} onOpenChange={(open) => !open && close()}>
        <SheetContent title="PC 선택" closeLabel="닫기">
          <List aria-label="등록한 PC">
            {pcs.map((item) => (
              <PcListItem
                key={item.id}
                {...pcItem(item)}
                selected={item.id === pc.id}
                onSelect={() => {
                  setCurrentId(item.id);
                  close();
                }}
              />
            ))}
          </List>
          <List className="mt-2">
            <AddPc count={pcs.length} />
            <ListItem
              title="PC 관리"
              description="이름을 바꾸거나 연결을 지워요"
              leading={<GearSixIcon aria-hidden className="size-6" />}
              onSelect={() => setOpened('manage')}
              chevron
            />
          </List>
        </SheetContent>
      </Sheet>
      <PcSheet
        pc={pc}
        isOpen={opened === 'pc' || opened === 'rename'}
        canRemove={opened === 'pc'}
        onRemove={() => setOpened('remove')}
        onClose={close}
      />
      <AlertDialog open={opened === 'remove'} onOpenChange={(open) => !open && close()}>
        <AlertDialogContent
          title={`‘${pc.name}’ 연결을 지울까요?`}
          description={
            isMany
              ? '이 폰에 저장된 이 PC의 대화와 아직 보내지 못한 메시지가 지워집니다. PC에 있는 대화는 남습니다. 다른 PC의 연결과 대화는 그대로입니다.'
              : '이 폰에 저장된 대화와 아직 보내지 못한 메시지가 지워집니다. PC에 있는 대화는 남지만, 다시 연결할 때까지 이 폰에서 보거나 승인할 수 없습니다.'
          }
          cancelLabel="취소"
          actionLabel="지우기"
          tone="danger"
          onAction={fn()}
        />
      </AlertDialog>
    </div>
  );
}

const pcItem = ({ name, state, statusText, waiting }: Pc) => ({
  name,
  state,
  statusText,
  waitingText: waiting > 0 ? `확인할 일 ${String(waiting)}` : undefined,
});

function AddPc({ count }: { count: number }) {
  const isFull = count >= MAX_PCS;
  return (
    <ListItem
      title="다른 PC 연결"
      disabled={isFull}
      leading={<PlusIcon aria-hidden weight="bold" className="size-6" />}
      onSelect={fn()}
      {...(isFull && {
        description: `PC는 ${String(MAX_PCS)}대까지 연결할 수 있어요. 안 쓰는 PC의 연결을 지워 주세요.`,
      })}
    />
  );
}

function Rooms({ rooms }: { rooms: readonly Room[] }) {
  return (
    <div className="flex min-h-full flex-col gap-4">
      <List aria-label="채팅방">
        {rooms.map((room) => (
          <RoomListItem key={room.title} {...room} onSelect={fn()} />
        ))}
      </List>
      <div className="sticky bottom-0 mt-auto flex justify-end pt-2">
        <Button size="lg" icon={<PlusIcon weight="bold" />} className="shadow-float">
          새 채팅
        </Button>
      </div>
    </div>
  );
}

function TabBar({ current, onSelect }: { current: Tab; onSelect: (tab: Tab) => void }) {
  return (
    <nav aria-label="주 메뉴" className="flex bg-bg px-4 py-2">
      {tabs.map(({ id, name, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? 'page' : undefined}
          onClick={() => onSelect(id)}
          className={cn(
            'pressable focus-ring flex flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-caption font-medium',
            id === current ? 'text-text' : 'text-text-muted',
          )}
        >
          <Icon weight={id === current ? 'fill' : 'regular'} className="size-6" aria-hidden />
          {name}
        </button>
      ))}
    </nav>
  );
}

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-title font-bold wrap-anywhere">{title}</h2>
      {children}
    </section>
  );
}

function Settings({
  pc,
  count,
  onOpen,
}: {
  pc: Pc;
  count: number;
  onOpen: (opened: Opened) => void;
}) {
  return (
    <div className="flex flex-col gap-10">
      <SettingsSection title={pc.name}>
        <List variant="card" aria-label="연결한 PC">
          <DeviceTile
            kind="pc"
            name={pc.name}
            status={pc.state === 'online' ? 'connected' : 'disconnected'}
            statusLabel={pc.state === 'online' ? 'PC와 연결됨' : pc.statusText}
            action={
              <IconButton
                label={`${pc.name} 이름 바꾸기`}
                icon={<PencilSimpleIcon weight="bold" />}
                onClick={() => onOpen('rename')}
              />
            }
          />
        </List>
        <List variant="card" aria-label="이 PC의 설정">
          <ListItem
            title="예약"
            description="정한 시각에 PC가 혼자 시작해요"
            leading={<ClockIcon aria-hidden className="size-6" />}
            chevron
            onSelect={fn()}
          />
          <ListItem
            title="자주 쓰는 지시"
            description="입력창에서 골라 써요"
            leading={<NotePencilIcon aria-hidden className="size-6" />}
            chevron
            onSelect={fn()}
          />
          <ListItem
            title="내 정보"
            description="이름, 전화번호, 생년월일"
            leading={<IdentificationCardIcon aria-hidden className="size-6" />}
            chevron
            onSelect={fn()}
          />
        </List>
        {count === 1 && (
          <Button variant="secondary" onClick={() => onOpen('remove')}>
            이 폰에서 연결 지우기
          </Button>
        )}
      </SettingsSection>
      <SettingsSection title="이 폰">
        <List variant="card" aria-label="PC 연결">
          <AddPc count={count} />
          {count > 1 && (
            <ListItem
              title="PC 관리"
              description="이름을 바꾸거나 연결을 지워요"
              meta={`${String(count)}대`}
              leading={<DesktopTowerIcon aria-hidden className="size-6" />}
              chevron
              onSelect={() => onOpen('manage')}
            />
          )}
        </List>
        <Switch label="알림 받기" defaultChecked />
        <Switch label="앱 잠금" />
      </SettingsSection>
    </div>
  );
}

function ManagePage({
  pcs,
  onClose,
  onSelect,
}: {
  pcs: readonly Pc[];
  onClose: () => void;
  onSelect: () => void;
}) {
  return (
    <div className="fixed inset-0 z-10 flex flex-col overflow-y-auto bg-bg">
      <header className="flex items-center gap-1 px-2 py-2">
        <IconButton label="뒤로" icon={<ArrowLeftIcon weight="bold" />} onClick={onClose} />
        <h2 className="text-title font-bold">PC 관리</h2>
      </header>
      <div className="flex flex-col gap-4 px-4 pb-6">
        <List variant="card" aria-label="등록한 PC">
          {pcs.map((pc) => (
            <PcListItem
              key={pc.id}
              {...pcItem(pc)}
              waitingText={undefined}
              chevron
              onSelect={onSelect}
            />
          ))}
        </List>
        <List variant="card">
          <AddPc count={pcs.length} />
        </List>
      </div>
    </div>
  );
}

function PcSheet({
  pc,
  isOpen,
  canRemove,
  onRemove,
  onClose,
}: {
  pc: Pc;
  isOpen: boolean;
  canRemove: boolean;
  onRemove: () => void;
  onClose: () => void;
}) {
  const isOnline = pc.state === 'online';
  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent title={canRemove ? pc.name : 'PC 이름 바꾸기'} closeLabel="닫기">
        <div className="flex flex-col gap-3">
          <PcNameForm
            name={pc.name}
            label="PC 이름"
            hint={
              isOnline
                ? '이 PC와 연결된 모든 폰에 보여요. 비우면 컴퓨터 이름으로 돌아가요.'
                : 'PC와 연결되면 이름을 바꿀 수 있어요.'
            }
            submitLabel="저장"
            maxLength={MAX_NAME}
            disabled={!isOnline}
            onSubmit={onClose}
          />
          {canRemove && (
            <Button variant="ghost" className="text-danger-strong" onClick={onRemove}>
              이 폰에서 연결 지우기
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export const One: Story = {
  name: '1대: 채팅',
  render: () => <Phone pcs={[home]} />,
};
export const OneSettings: Story = {
  name: '1대: 설정',
  render: () => <Phone pcs={[home]} startTab="settings" />,
};
export const Two: Story = {
  name: '2대: 채팅',
  render: () => <Phone pcs={two} />,
};
export const TwoChoose: Story = {
  name: '2대: PC 선택',
  render: () => <Phone pcs={two} startOpened="choose" />,
};
export const TwoSwitch: Story = {
  name: '2대: 바꾸기',
  render: () => <Phone pcs={two} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /집 PC.*PC 바꾸기/ }));
    const sheet = await screen.findByRole('dialog', { name: 'PC 선택' });
    await expect(within(sheet).getByRole('button', { name: '집 PC' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await userEvent.click(within(sheet).getByRole('button', { name: '맥북' }));
    await expect(await within(canvasElement).findByText('회의록 요약')).toBeVisible();
  },
};
export const TwoSettings: Story = {
  name: '2대: 설정',
  render: () => <Phone pcs={two} startTab="settings" />,
};
export const Five: Story = {
  name: '5대: 긴 이름',
  render: () => <Phone pcs={five} start="studio" />,
};
export const FiveChoose: Story = {
  name: '5대: PC 선택',
  render: () => <Phone pcs={five} startOpened="choose" />,
};
export const Offline: Story = {
  name: '5대: 꺼진 PC',
  render: () => <Phone pcs={five} start="office" />,
};
export const NeedsUpdate: Story = {
  name: '5대: 업데이트가 필요한 PC',
  render: () => <Phone pcs={five} start="old" />,
};
export const Manage: Story = {
  name: '5대: PC 관리',
  render: () => <Phone pcs={five} startOpened="manage" />,
};
export const Rename: Story = {
  name: '이름 바꾸기',
  render: () => <Phone pcs={two} startOpened="pc" />,
};
export const RenameOffline: Story = {
  name: '이름 바꾸기: 꺼진 PC',
  render: () => <Phone pcs={five} start="office" startOpened="pc" />,
};
export const Remove: Story = {
  name: '연결 지우기',
  render: () => <Phone pcs={two} start="macbook" startOpened="remove" />,
};

function Pairing({ children, canGoBack }: { children: ReactNode; canGoBack: boolean }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-6">
      <div className="-mx-4 min-h-15 py-2">
        {canGoBack && <IconButton label="뒤로" icon={<ArrowLeftIcon weight="bold" />} />}
      </div>
      <div className="flex flex-1 flex-col justify-center gap-6">{children}</div>
    </main>
  );
}

export const Add: Story = {
  name: '다른 PC 연결',
  render: () => (
    <Pairing canGoBack>
      <header className="flex flex-col items-center gap-2 text-center text-balance">
        <Mascot pose="hello" size={160} />
        <h1 className="text-title font-bold">다른 PC를 연결해 주세요</h1>
        <p className="text-label text-text-muted">
          새 PC의 테더캣 앱에서 ‘폰 연결’을 누르면 QR이 나옵니다. 지금 연결된 PC와 대화는 그대로
          남아요.
        </p>
      </header>
      <div className="flex flex-col gap-2">
        <Button size="lg" block>
          QR 스캔
        </Button>
        <Button size="lg" variant="secondary" block>
          코드로 연결
        </Button>
      </div>
    </Pairing>
  ),
};

export const Added: Story = {
  name: '다른 PC 연결: 이름 정하기',
  render: () => (
    <Pairing canGoBack={false}>
      <header className="flex flex-col items-center gap-2 text-center text-balance">
        <Mascot pose="connect" size={160} />
        <h1 className="text-title font-bold">연결했어요</h1>
        <p className="text-label text-text-muted">알아보기 쉬운 이름을 붙여 보세요.</p>
      </header>
      <div className="flex flex-col gap-2">
        <PcNameForm
          name="DESKTOP-4F7K2Q"
          label="PC 이름"
          hint="이 PC와 연결된 모든 폰에 보여요."
          submitLabel="저장하고 시작"
          maxLength={MAX_NAME}
          onSubmit={fn()}
        />
        <Button size="lg" variant="ghost" block>
          나중에 할게요
        </Button>
      </div>
    </Pairing>
  ),
};

function Input({ above }: { above?: ReactNode }) {
  const [value, setValue] = useState('');
  return (
    <Composer
      labels={composerLabels}
      value={value}
      onValueChange={setValue}
      onSend={fn()}
      onAttach={fn()}
      above={above}
    />
  );
}

const back = <IconButton label="뒤로" icon={<ArrowLeftIcon weight="bold" />} />;

function Chip({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <Button size="sm" variant="secondary" icon={icon}>
      {children}
      <CaretDownIcon weight="bold" aria-hidden className="ml-1 inline size-3.5" />
    </Button>
  );
}

export const NewChat: Story = {
  name: '새 채팅',
  render: () => (
    <main className="flex h-dvh flex-col">
      <ChatHeader title="새 채팅" state="idle" place="맥북" statusText="대기 중" leading={back} />
      <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto">
        <EmptyState
          image={<Mascot pose="hello" size={140} />}
          title="무엇을 도와드릴까요?"
          description="폰에서 적으면 ‘맥북’에서 작업합니다."
        />
      </div>
      <Input
        above={
          <div className="flex flex-wrap gap-2 px-1">
            <Chip icon={<FolderIcon weight="fill" />}>폴더 없이</Chip>
            <Chip icon={<ShieldCheckIcon weight="fill" />}>확인 후 실행</Chip>
          </div>
        }
      />
    </main>
  ),
};

export const Chat: Story = {
  name: '채팅',
  render: () => (
    <main className="flex h-dvh flex-col">
      <ChatHeader
        title="자막 만들기"
        state="working"
        place={studio.name}
        statusText="작업 중"
        leading={back}
        trailing={<IconButton label="더 보기" icon={<DotsThreeVerticalIcon weight="bold" />} />}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4">
        <MessageGroup from="user" label="내 메시지">
          <MessageBubble from="user">어제 찍은 영상에 자막을 만들어 줘.</MessageBubble>
        </MessageGroup>
        <MessageGroup from="assistant" label="테더캣의 답변">
          <MessageBubble from="assistant">12분까지 받아 적었습니다.</MessageBubble>
        </MessageGroup>
      </div>
      <Input />
    </main>
  ),
};

export const Search: Story = {
  name: '검색',
  render: () => (
    <main className="flex h-dvh flex-col">
      <div className="flex items-center gap-1 py-2 pr-4 pl-2">
        {back}
        <TextField
          label="‘집 PC’에서 채팅 검색"
          hideLabel
          type="search"
          placeholder="제목이나 대화 내용"
          className="min-w-0 flex-1"
          icon={<MagnifyingGlassIcon weight="bold" />}
        />
      </div>
      <p className="px-5 text-caption text-text-muted">‘집 PC’의 대화에서 찾아요.</p>
    </main>
  ),
};

export const Share: Story = {
  name: '공유받은 글 넣기',
  render: () => (
    <>
      <Phone pcs={two} />
      <Sheet open>
        <SheetContent title="어디에 넣을까요?" closeLabel="닫기">
          <div className="squircle mb-3 rounded-card bg-surface px-4 py-3 text-label">
            이번 주말 날씨와 가 볼 만한 곳
          </div>
          <Select
            label="PC"
            className="mb-3"
            defaultValue="home"
            options={two.map(({ id, name, statusText }) => ({
              value: id,
              label: name,
              description: statusText,
            }))}
          />
          <List aria-label="넣을 채팅">
            <ListItem
              title="새 채팅"
              description="입력창에 넣고, 보내기 전에 고칠 수 있어요"
              leading={<PlusIcon aria-hidden weight="bold" className="size-6" />}
              onSelect={fn()}
            />
            {home.rooms.map(({ title }) => (
              <ListItem key={title} title={title} onSelect={fn()} />
            ))}
          </List>
        </SheetContent>
      </Sheet>
    </>
  ),
};

function DesktopStatus({ isRenaming }: { isRenaming: boolean }) {
  return (
    <main className="min-h-dvh p-7" data-density="compact">
      <h1 className="mb-4 text-title font-bold">상태</h1>
      <section className="squircle flex items-center gap-5 rounded-card bg-surface px-6 py-5">
        <Mascot pose="hello" size={96} />
        <div className="min-w-0">
          <p className="text-title font-bold">준비됐어요</p>
          <div className="flex items-center gap-1">
            <p className="min-w-0 text-label wrap-anywhere text-text-muted">집 PC</p>
            <IconButton
              size="sm"
              label="PC 이름 바꾸기"
              icon={<PencilSimpleIcon weight="bold" />}
            />
          </div>
        </div>
      </section>
      <Dialog open={isRenaming}>
        <DialogContent title="PC 이름 바꾸기" closeLabel="닫기">
          <PcNameForm
            name="집 PC"
            label="PC 이름"
            hint="연결된 모든 폰에 이 이름으로 보여요. 비우면 컴퓨터 이름으로 돌아가요."
            placeholder="DESKTOP-4F7K2Q"
            submitLabel="저장"
            maxLength={MAX_NAME}
            onSubmit={fn()}
          />
        </DialogContent>
      </Dialog>
    </main>
  );
}

export const Desktop: Story = {
  name: 'PC 앱: 상태',
  globals: windowGlobals,
  render: () => <DesktopStatus isRenaming={false} />,
};
export const DesktopRename: Story = {
  name: 'PC 앱: 이름 바꾸기',
  globals: windowGlobals,
  render: () => <DesktopStatus isRenaming />,
};
