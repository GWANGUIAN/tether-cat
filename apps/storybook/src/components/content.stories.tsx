import {
  DesktopTowerIcon,
  DeviceMobileIcon,
  DotsThreeIcon,
  FolderIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Accordion,
  AccordionItem,
  Avatar,
  Badge,
  Button,
  ClaudeIcon,
  EmptyState,
  IconButton,
  List,
  ListItem,
  Mascot,
  ScrollArea,
  Separator,
} from '@tethercat/ui';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const onOpen = fn();
const onMenu = fn();

const meta = {
  title: '컴포넌트/내용',
  beforeEach: () => {
    onOpen.mockClear();
    onMenu.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col flex-nowrap items-stretch';
const face = new URL('@tethercat/ui/assets/cat/face-96.webp', import.meta.url).href;

export const Avatars: Story = {
  name: 'Avatar, Separator',
  render: () => (
    <Page>
      <Specimen name="Avatar: sm, md, lg">
        <Avatar size="sm" alt="PC" tone="primary" fallback={<DesktopTowerIcon weight="fill" />} />
        <Avatar alt="폰" tone="accent" fallback={<DeviceMobileIcon weight="fill" />} />
        <Avatar size="lg" alt="폴더" fallback={<FolderIcon weight="fill" />} />
        <Avatar alt="불러오지 못한 그림" src="/missing.webp" fallback="여" tone="success" />
        <Avatar size="lg" alt="테더캣" src={face} fallback="테" tone="primary" />
      </Specimen>
      <Specimen name="ClaudeIcon: 아바타, 버튼">
        <Avatar alt="Claude" fallback={<ClaudeIcon />} />
        <Button size="sm" variant="secondary" icon={<ClaudeIcon />}>
          기본 모델
        </Button>
      </Specimen>
      <Specimen name="Separator" className="flex-nowrap">
        <span>PC</span>
        <Separator orientation="vertical" />
        <span>폰</span>
        <Separator className="flex-1 shrink" />
        <span>끝</span>
      </Specimen>
    </Page>
  ),
};

const renderLists = () => (
  <Page>
    <Specimen name="누를 수 있는 항목: 기본, 선택, 비활성" className={column}>
      <List reveal>
        <ListItem
          leading={<Avatar alt="" tone="primary" fallback={<FolderIcon weight="fill" />} />}
          title="여행 사진 정리"
          description="사진 248장을 날짜별 폴더로 옮겼습니다."
          meta="오후 2:14"
          onSelect={onOpen}
          trailing={
            <IconButton
              size="sm"
              label="여행 사진 정리 메뉴"
              icon={<DotsThreeIcon weight="bold" />}
              onClick={onMenu}
            />
          }
        />
        <ListItem
          leading={<Avatar alt="" fallback="회" />}
          title="회의록 요약"
          description="승인을 기다리고 있습니다."
          meta="어제"
          onSelect={onOpen}
          selected
          trailing={
            <Badge tone="accent" variant="solid">
              1
            </Badge>
          }
        />
        <ListItem
          leading={<Avatar alt="" fallback="보" />}
          title="보관된 대화"
          description="PC에 연결하면 열 수 있습니다."
          onSelect={onOpen}
          disabled
        />
      </List>
    </Specimen>
    <Specimen name="card" className={column}>
      <List variant="card">
        <ListItem title="작업 폴더" meta="3개" onSelect={onOpen} chevron />
        <ListItem title="테마" meta="시스템 설정" onSelect={onOpen} chevron />
        <ListItem title="버전" meta="1.0.0" />
      </List>
    </Specimen>
  </Page>
);

export const Lists: Story = {
  name: 'List, ListItem',
  render: renderLists,
};

export const ListItemActions: Story = {
  name: '항목과 버튼이 따로 눌림',
  render: renderLists,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '여행 사진 정리 메뉴' }));
    await expect(onMenu).toHaveBeenCalledOnce();
    await expect(onOpen).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole('button', { name: '여행 사진 정리' }));
    await expect(onOpen).toHaveBeenCalledOnce();
  },
};

export const Accordions: Story = {
  name: 'Accordion',
  render: () => (
    <Page>
      <Accordion type="single" collapsible defaultValue="steps">
        <AccordionItem value="steps" title="과정 보기" meta="38단계 · 4분 12초">
          날짜와 장소를 읽어 폴더를 나누고, 이름이 겹치는 사진은 옮기지 않았습니다.
        </AccordionItem>
        <AccordionItem value="files" title="변경한 파일" meta="6개">
          2026년 봄부터 겨울까지 여섯 개의 폴더를 만들었습니다.
        </AccordionItem>
        <AccordionItem value="captures" title="화면 캡처" disabled>
          캡처가 없습니다.
        </AccordionItem>
      </Accordion>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const files = canvas.getByRole('button', { name: /변경한 파일/ });
    files.focus();
    await userEvent.keyboard('{Enter}');
    await expect(files).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(canvas.queryByText(/날짜와 장소를 읽어/)).not.toBeInTheDocument());
  },
};

export const Empty: Story = {
  name: 'EmptyState',
  render: () => (
    <Page className="justify-center">
      <EmptyState
        image={<Mascot pose="empty-chat" size={168} />}
        title="아직 대화가 없습니다"
        description="PC에서 할 일을 편하게 적어 보세요. 테더캣이 대신 처리합니다."
        action={<Button icon={<PlusIcon weight="bold" />}>새 대화</Button>}
      />
    </Page>
  ),
};

export const Scroll: Story = {
  name: 'ScrollArea',
  render: () => (
    <Page>
      <ScrollArea label="최근 폴더" className="h-72 rounded-card bg-surface">
        <List className="p-1.5">
          {Array.from({ length: 20 }, (_, index) => (
            <ListItem key={index} title={`폴더 ${String(index + 1)}`} />
          ))}
        </List>
      </ScrollArea>
    </Page>
  ),
};
