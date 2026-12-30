import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  ConnectorBrowser,
  ConnectorDetail,
  LoginCode,
  ConnectorIcon,
  EmptyState,
} from '@tethercat/ui';
import { fn } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const meta = { title: '에이전트/연동' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col flex-nowrap items-stretch';

export const Browser: Story = {
  name: 'ConnectorBrowser',
  render: () => (
    <Page>
      <Specimen name="추천, 연결됨, 전체와 검색" className={column}>
        <ConnectorBrowser
          labels={{ recommended: '추천', connected: '연결됨', all: '전체', search: '연동 검색' }}
          items={[
            {
              id: 'google-gmail',
              name: 'Gmail',
              description: '메일을 찾아 읽고 보냅니다.',
              category: '메일',
              status: 'connected',
              statusLabel: '연결됨',
              recommended: true,
            },
            {
              id: 'google-calendar',
              name: '캘린더',
              description: '일정을 찾고 만듭니다.',
              category: '일정',
              status: 'attention',
              statusLabel: '다시 연결 필요',
              recommended: true,
            },
            { id: 'custom', name: '내 서버', status: 'disconnected', statusLabel: '연결 안 됨' },
          ]}
          empty={<EmptyState title="여기에는 연동이 없어요" />}
          onSelect={fn()}
        />
      </Specimen>
    </Page>
  ),
};

const services = [
  'google-gmail',
  'google-calendar',
  'google-drive',
  'notion',
  'slack',
  'kakaotalk',
  'linear',
  'atlassian',
  'asana',
  'todoist',
  'airtable',
  'github',
  'vercel',
  'cloudflare',
  'supabase',
  'sentry',
  'figma',
  'canva',
  'stripe',
  'custom',
];

export const Icons: Story = {
  name: 'ConnectorIcon',
  render: () => (
    <Page>
      <Specimen name="목록, 상세">
        {services.map((id) => (
          <ConnectorIcon key={id} id={id} />
        ))}
      </Specimen>
      <Specimen name="채팅의 연동 선택">
        {services.map((id) => (
          <ConnectorIcon key={id} id={id} size="sm" />
        ))}
      </Specimen>
    </Page>
  ),
};

const sections = [
  { title: '바로 해요', items: ['메일 찾기와 읽기', '첨부 파일 받기'] },
  { title: '승인을 받고 해요', items: ['메일 보내기, 답장, 전달', '휴지통으로 옮기기'] },
];

export const Detail: Story = {
  name: 'ConnectorDetail',
  render: () => (
    <Page>
      <Specimen name="연결됨" className={column}>
        <ConnectorDetail
          id="google-gmail"
          status="connected"
          statusLabel="연결됨"
          account="me@example.com"
          description="메일을 찾아 읽고 보냅니다."
          result={{ ok: true, message: '연결됐습니다. 도구 31개를 쓸 수 있습니다.' }}
          sections={sections}
        >
          <Button variant="secondary">연결 시험</Button>
          <Button variant="ghost">연결 해제</Button>
        </ConnectorDetail>
      </Specimen>
      <Specimen name="로그인을 기다리는 중" className={column}>
        <ConnectorDetail
          id="google-gmail"
          status="attention"
          statusLabel="연결하는 중"
          waiting="claude.ai가 열리면 Gmail의 연결을 누르고 승인해 주세요. PC에서 쓰는 Claude 계정은 ab***@example.com이에요."
          sections={[]}
        >
          <Button variant="secondary">연결 취소</Button>
        </ConnectorDetail>
      </Specimen>
      <Specimen name="코드로 로그인하는 중" className={column}>
        <ConnectorDetail
          id="github"
          status="attention"
          statusLabel="연결하는 중"
          waiting="승인 화면을 열고 아래 코드를 넣은 뒤 허용해 주세요."
          sections={[]}
        >
          <LoginCode
            label="로그인 코드"
            code="ABCD-1234"
            copy={{
              getLabel: (target) => `${target} 복사`,
              copiedLabel: '복사했어요',
              onCopy: async () => true,
            }}
          />
          <Button>승인 화면 열기</Button>
        </ConnectorDetail>
      </Specimen>
      <Specimen name="연결하지 못함" className={column}>
        <ConnectorDetail
          id="google-gmail"
          status="disconnected"
          statusLabel="연결 안 됨"
          problem="로그인 화면에서 허용하지 않았습니다."
          sections={sections}
        >
          <Button>연결</Button>
        </ConnectorDetail>
      </Specimen>
    </Page>
  ),
};
