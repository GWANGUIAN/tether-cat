import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Badge,
  Banner,
  Button,
  IconButton,
  Progress,
  Skeleton,
  Spinner,
  Tooltip,
  useToast,
  type Tone,
} from '@tethercat/ui';
import { PushPinIcon } from '@phosphor-icons/react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const onUndo = fn();

const meta = {
  title: '컴포넌트/상태 알림',
  beforeEach: () => {
    onUndo.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col flex-nowrap items-stretch';
const badges: [Tone, string][] = [
  ['neutral', '대기'],
  ['primary', '작업 중'],
  ['accent', '승인 필요'],
  ['success', '완료'],
  ['danger', '실패'],
];

export const Badges: Story = {
  name: 'Badge',
  render: () => (
    <Page>
      <Specimen name="soft">
        {badges.map(([tone, text]) => (
          <Badge key={tone} tone={tone}>
            {text}
          </Badge>
        ))}
      </Specimen>
      <Specimen name="soft, 점">
        {badges.map(([tone, text]) => (
          <Badge key={tone} tone={tone} dot>
            {text}
          </Badge>
        ))}
      </Specimen>
      <Specimen name="solid">
        {badges.map(([tone], index) => (
          <Badge key={tone} tone={tone} variant="solid">
            {[1, 3, 12, 48, '99+'][index]}
          </Badge>
        ))}
      </Specimen>
    </Page>
  ),
};

export const Banners: Story = {
  name: 'Banner',
  render: () => (
    <Page className="gap-3">
      <Banner title="PC가 잠들어 있습니다">깨어나면 보내 둔 메시지부터 처리합니다.</Banner>
      <Banner
        tone="primary"
        title="새 버전이 있습니다"
        action={<Button size="sm">업데이트</Button>}
      />
      <Banner
        tone="accent"
        title="승인이 필요합니다"
        action={
          <Button size="sm" variant="secondary">
            확인하기
          </Button>
        }
      >
        메일 1통을 보내려고 합니다.
      </Banner>
      <Banner tone="success" title="연결됐습니다" dismiss={{ label: '닫기', onDismiss: fn() }} />
      <Banner tone="danger" title="연결이 끊겼습니다" dismiss={{ label: '닫기', onDismiss: fn() }}>
        인터넷 연결을 확인해 주세요. 다시 연결되면 이어서 진행합니다.
      </Banner>
    </Page>
  ),
};

export const Loading: Story = {
  name: 'Spinner, Progress, Skeleton',
  render: () => (
    <Page>
      <Specimen name="Spinner: sm, md, lg">
        <Spinner size="sm" className="text-primary-strong" />
        <Spinner className="text-primary-strong" label="불러오는 중" />
        <Spinner size="lg" className="text-primary-strong" />
      </Specimen>
      <Specimen name="Progress: 0, 40, 100, 알 수 없음" className={column}>
        <Progress label="사진 옮기기" value={0} />
        <Progress label="사진 옮기기" value={40} />
        <Progress label="사진 옮기기" value={100} />
        <Progress label="준비하는 중" value={null} />
      </Specimen>
      <Specimen name="Skeleton" className="flex-nowrap">
        <Skeleton className="size-11 shrink-0 rounded-md" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="w-2/5" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      </Specimen>
    </Page>
  ),
};

function ToastButtons() {
  const show = useToast();
  return (
    <Page>
      <Specimen name="누르면 알림이 나타납니다">
        <Button
          variant="secondary"
          onClick={() => {
            show({
              tone: 'success',
              title: '대화를 보관했습니다',
              action: { label: '되돌리기', onSelect: onUndo },
            });
          }}
        >
          되돌릴 수 있는 알림
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            show({
              tone: 'danger',
              title: '파일을 보내지 못했습니다',
              description: '10MB보다 작은 파일을 골라 주세요.',
            });
          }}
        >
          오류 알림
        </Button>
      </Specimen>
    </Page>
  );
}

export const Toasts: Story = {
  name: 'Toast',
  render: () => <ToastButtons />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '오류 알림' }));
    await userEvent.click(canvas.getByRole('button', { name: '되돌릴 수 있는 알림' }));
    await expect(await screen.findByText('파일을 보내지 못했습니다')).toBeInTheDocument();
    await expect(await screen.findByText('대화를 보관했습니다')).toBeInTheDocument();
  },
};

export const ToastAction: Story = {
  name: 'Toast의 버튼',
  render: () => <ToastButtons />,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: '되돌릴 수 있는 알림' }),
    );
    await userEvent.click(await screen.findByRole('button', { name: '되돌리기' }));
    await expect(onUndo).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByText('대화를 보관했습니다')).not.toBeInTheDocument());
  },
};

export const Tooltips: Story = {
  name: 'Tooltip',
  render: () => (
    <Page className="pt-24">
      <Tooltip content="위에 고정">
        <IconButton label="위에 고정" variant="secondary" icon={<PushPinIcon />} />
      </Tooltip>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('button')).toHaveFocus();
    await expect(await screen.findByRole('tooltip')).toHaveTextContent('위에 고정');
  },
};
