import {
  BellIcon,
  ChatCircleIcon,
  DesktopTowerIcon,
  DotsThreeIcon,
  FolderIcon,
  GearSixIcon,
  LockIcon,
  PlugsIcon,
  PlusIcon,
  QrCodeIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import {
  Avatar,
  Badge,
  Banner,
  Button,
  cn,
  IconButton,
  List,
  ListItem,
  Mascot,
  OtpInput,
  Progress,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@tethercat/ui';
import { fn } from 'storybook/test';
import { phoneGlobals } from '../environment.js';

/** 실제 화면이 아니라, 컴포넌트를 함께 놓았을 때 어울리는지 보는 예시입니다. */
const meta = {
  title: '화면 예시/폰',
  globals: phoneGlobals,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const open = fn();

function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn('mx-auto flex min-h-dvh max-w-lg flex-col px-4', className)}>
      {children}
    </main>
  );
}

export const Connect: Story = {
  name: '폰 연결',
  render: () => (
    <Screen className="pb-6">
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-balance">
        <Mascot pose="connect" size={232} className="-my-4" />
        <h1 className="text-display font-bold">PC와 연결해 주세요</h1>
        <p className="text-label text-text-muted">
          PC의 테더캣에서 폰 연결을 열면 숫자 6자리가 보입니다.
        </p>
        <OtpInput
          label="연결 코드"
          hideLabel
          defaultValue="482"
          className="mt-6 w-full items-center"
          getCellLabel={(position, length) => `${String(length)}자리 중 ${String(position)}번째`}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Button size="lg" block>
          연결하기
        </Button>
        <Button size="lg" block variant="ghost" icon={<QrCodeIcon />}>
          QR 코드로 연결
        </Button>
      </div>
    </Screen>
  ),
};

function TabBar({ current }: { current: 'chat' | 'connectors' | 'settings' }) {
  const items = [
    { id: 'chat', name: '채팅', Icon: ChatCircleIcon },
    { id: 'connectors', name: '연동', Icon: PlugsIcon },
    { id: 'settings', name: '설정', Icon: GearSixIcon },
  ] as const;
  return (
    <nav aria-label="주 메뉴" className="sticky bottom-0 z-10 -mx-4 mt-auto flex bg-bg px-4 py-2">
      {items.map(({ id, name, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={id === current ? 'page' : undefined}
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

export const Chats: Story = {
  name: '대화 목록',
  render: () => (
    <Screen>
      <header className="flex items-center gap-2.5 pt-5 pb-4">
        <Mascot pose="working" size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="text-title font-bold">테더캣</h1>
          <p className="text-caption text-text-muted">거실 PC에서 작업하는 중</p>
        </div>
        <IconButton label="새 대화" variant="primary" icon={<PlusIcon weight="bold" />} />
      </header>
      <Banner
        tone="accent"
        title="승인이 필요합니다"
        action={
          <Button size="sm" variant="secondary">
            확인하기
          </Button>
        }
      >
        회의록을 메일로 보내려고 합니다.
      </Banner>
      <section className="squircle mt-3 rounded-card bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="font-semibold">여행 사진 정리</h2>
          <span className="text-caption text-text-muted tabular-nums">2분 8초</span>
        </div>
        <p className="mt-0.5 mb-3 text-label text-text-muted">사진 248장 중 156장을 옮겼습니다.</p>
        <Progress label="여행 사진 정리" value={63} />
      </section>
      <List reveal className="-mx-2 mt-3 pb-4">
        <ListItem
          leading={<Avatar alt="" tone="accent" fallback="회" />}
          title="회의록 요약"
          description="메일을 보내도 될까요?"
          meta="오후 2:14"
          onSelect={open}
          trailing={
            <Badge tone="accent" variant="solid">
              1
            </Badge>
          }
        />
        <ListItem
          leading={<Avatar alt="" tone="primary" fallback={<FolderIcon weight="fill" />} />}
          title="블로그 글 다듬기"
          description="맞춤법 12곳을 고쳤습니다."
          meta="어제"
          onSelect={open}
        />
        <ListItem
          leading={<Avatar alt="" fallback="가" />}
          title="가계부 표 만들기"
          description="12월 지출을 분류했습니다."
          meta="12월 24일"
          onSelect={open}
        />
      </List>
      <TabBar current="chat" />
    </Screen>
  ),
};

export const Settings: Story = {
  name: '설정',
  render: () => (
    <Screen>
      <h1 className="pt-6 pb-4 text-display font-bold">설정</h1>
      <section className="squircle flex items-center gap-4 rounded-card bg-surface p-4">
        <Avatar size="lg" alt="" tone="primary" fallback={<DesktopTowerIcon weight="fill" />} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">거실 PC</h2>
          <p className="text-caption text-text-muted">테더캣 1.0.0</p>
          <Badge tone="success" dot className="mt-1.5">
            연결됨
          </Badge>
        </div>
        <IconButton label="거실 PC 메뉴" icon={<DotsThreeIcon weight="bold" />} />
      </section>
      <h2 className="mt-7 mb-1 px-1 text-caption font-medium text-text-muted">알림</h2>
      <div className="squircle rounded-card bg-surface px-4 py-1.5">
        <Switch
          label="승인 요청"
          description="답을 기다리는 동안 작업이 멈춥니다."
          defaultChecked
        />
        <Switch label="작업 완료" defaultChecked />
        <Switch label="진행 상황" />
      </div>
      <h2 className="mt-7 mb-2 px-1 text-caption font-medium text-text-muted">화면</h2>
      <Tabs defaultValue="system">
        <TabsList aria-label="테마" className="w-full" data-allow-scroll-x>
          <TabsTrigger value="system">시스템</TabsTrigger>
          <TabsTrigger value="light">라이트</TabsTrigger>
          <TabsTrigger value="dark">다크</TabsTrigger>
        </TabsList>
        {['system', 'light', 'dark'].map((value) => (
          <TabsContent key={value} value={value} className="px-1 pt-2 text-caption text-text-muted">
            {value === 'system' ? '기기 설정을 따릅니다.' : '항상 이 화면을 씁니다.'}
          </TabsContent>
        ))}
      </Tabs>
      <List variant="card" className="my-6">
        <ListItem
          leading={<LockIcon className="size-6" />}
          title="앱 잠금"
          meta="꺼짐"
          onSelect={open}
          chevron
        />
        <ListItem
          leading={<BellIcon className="size-6" />}
          title="방해 금지"
          meta="밤 11시부터"
          onSelect={open}
          chevron
        />
        <ListItem
          leading={<FolderIcon className="size-6" />}
          title="작업 폴더"
          meta="3개"
          onSelect={open}
          chevron
        />
      </List>
      <TabBar current="settings" />
    </Screen>
  ),
};
