import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ApprovalCard,
  ChatHeader,
  ChoiceChips,
  Composer,
  ConnectorTile,
  DataTable,
  DiffView,
  FactsCard,
  FilesCard,
  LinksCard,
  List,
  Markdown,
  MessageBubble,
  MessageGroup,
  NoticeCard,
  PlanList,
  ReportCard,
  RoomListItem,
  RunCard,
  RunTimeline,
  WorkspaceTile,
} from '@tethercat/ui';
import { fn } from 'storybook/test';
import {
  composerLabels,
  copy,
  markdownLabels,
  planLabels,
  reportLabels,
  showMore,
  statusLabels,
} from '../labels.js';
import { Page } from '../layout.js';

const meta = { title: '채팅/극단적인 내용' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Everything({ text }: { text: string }) {
  return (
    <Page className="gap-3">
      <ChatHeader
        className="relative"
        title={text || '새 대화'}
        state="working"
        statusText={text}
      />
      <MessageGroup from="user" label="내가 보냄">
        <MessageBubble from="user" delivery={{ status: 'queued', text: '연결되면 보냅니다' }}>
          {text}
        </MessageBubble>
      </MessageGroup>
      <MessageBubble from="assistant">
        <Markdown labels={markdownLabels} copy={copy}>
          {`${text}\n\n- ${text}\n\n\`${text}\`\n\n\`\`\`\n${text}\n\`\`\`\n\n| 이름 | 값 |\n|---|---|\n| ${text} | ${text} |`}
        </Markdown>
      </MessageBubble>
      <RunCard
        state="running"
        stateLabel="작업 중"
        title={text}
        elapsed="1분"
        steps="3단계"
        onOpen={fn()}
      />
      <RunTimeline
        label="작업 과정"
        statusLabels={statusLabels}
        items={[
          { type: 'step', id: '1', kind: 'file', label: text, detail: text, status: 'done' },
          { type: 'group', id: '2', label: text, meta: '2단계', status: 'failed', children: [] },
        ]}
      />
      <PlanList
        label="작업 계획"
        statusLabels={planLabels}
        items={[{ text, status: 'in_progress' }]}
      />
      <ReportCard
        status="success"
        statusLabel="완료"
        title={text}
        labels={reportLabels}
        copy={copy}
        sections={[
          { heading: text, status: text, facts: [{ label: text, value: text, copyable: true }] },
        ]}
      />
      <FactsCard title={text} labels={showMore} facts={[{ label: text, value: text }]} />
      <DataTable
        title={text}
        label="표"
        labels={showMore}
        columns={[{ label: text }, { label: text, align: 'end' }]}
        rows={[[text, text]]}
        highlight={{ row: 0, label: '추천' }}
      />
      <NoticeCard tone="warning" title={text}>
        {text}
      </NoticeCard>
      <FilesCard
        label="파일"
        labels={showMore}
        onOpen={fn()}
        files={[{ id: '1', name: text || '이름 없음', mime: '', description: '' }]}
      />
      <LinksCard
        label="링크"
        labels={showMore}
        links={[{ title: text || '제목 없음', url: `https://example.com/${text}` }]}
      />
      <ChoiceChips
        prompt={text}
        onChoose={fn()}
        options={[{ id: '1', label: text || '이름 없음' }]}
      />
      <ApprovalCard
        risk="command"
        riskLabel="명령 실행"
        title={text}
        body={text}
        facts={[{ label: '위치', value: text }]}
        state="pending"
        statusText="9분 안에 답해 주세요"
        labels={{ allow: '실행하기', deny: '거절' }}
        onAllow={fn()}
        onDeny={fn()}
      />
      <DiffView
        path={`${text}/${text}.md`}
        change="modified"
        changeLabel="수정"
        additions={1}
        deletions={0}
        labels={showMore}
        hunks={[{ lines: [{ kind: 'added', number: 123_456, text }] }]}
      />
      <List>
        <RoomListItem
          title={text || '새 대화'}
          preview={text}
          time="오후 2:14"
          folder={text}
          unread={{ count: 0, label: '' }}
          onSelect={fn()}
        />
        <WorkspaceTile name={text} path={text} status="connected" statusLabel="사용 가능" />
        <ConnectorTile id="custom" name={text} status="disconnected" statusLabel="연결 안 됨" />
      </List>
      <Composer
        labels={composerLabels}
        value={text}
        onValueChange={fn()}
        onSend={fn()}
        attachments={[{ id: '1', name: text }]}
        onRemoveAttachment={fn()}
      />
    </Page>
  );
}

export const LongWord: Story = {
  name: '아주 긴 단어',
  render: () => <Everything text={'Donaudampfschifffahrtsgesellschaft'.repeat(4)} />,
};

export const LongKorean: Story = {
  name: '띄어쓰기 없는 긴 한글',
  render: () => <Everything text={'가나다라마바사아자차카타파하'.repeat(6)} />,
};

export const Emoji: Story = {
  name: '이모지',
  render: () => <Everything text="👩‍👩‍👧‍👦 가족 여행 🇰🇷 준비 ✅" />,
};

export const EmptyValues: Story = {
  name: '빈 값',
  render: () => <Everything text="" />,
};

export const LongTable: Story = {
  name: '긴 표',
  render: () => (
    <Page>
      <MessageBubble from="assistant">
        <Markdown labels={markdownLabels}>
          {[
            '| 날짜 | 가게 | 분류 | 금액 | 메모 |',
            '|---|---|---|---:|---|',
            ...Array.from(
              { length: 60 },
              (_, index) =>
                `| 12월 ${String((index % 28) + 1)}일 | 동네 가게 ${String(index + 1)} | 식비 | ${String(index * 1300 + 900)}원 | 저녁에 먹을 재료를 샀습니다 |`,
            ),
          ].join('\n')}
        </Markdown>
      </MessageBubble>
    </Page>
  ),
};
