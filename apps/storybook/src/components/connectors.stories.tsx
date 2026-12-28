import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, ConnectorBrowser, ConnectorDetail, EmptyState } from '@tethercat/ui';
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
              id: 'gmail',
              name: 'Gmail',
              description: '메일을 찾아 읽고 보냅니다.',
              category: '메일',
              status: 'connected',
              statusLabel: '연결됨',
              recommended: true,
            },
            {
              id: 'calendar',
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
          status="attention"
          statusLabel="연결하는 중"
          waiting="연결하고 있어요. PC에 브라우저가 열리면 로그인해 주세요."
          sections={[]}
        >
          <Button variant="secondary">연결 취소</Button>
        </ConnectorDetail>
      </Specimen>
      <Specimen name="연결하지 못함" className={column}>
        <ConnectorDetail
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
