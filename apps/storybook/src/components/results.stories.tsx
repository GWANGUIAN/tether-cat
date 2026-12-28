import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ChoiceChips,
  DataTable,
  DiffView,
  FactsCard,
  FilesCard,
  LinksCard,
  NoticeCard,
  ReportCard,
  type DiffLine,
} from '@tethercat/ui';
import { expect, fn, userEvent, within } from 'storybook/test';
import { copy, onCopy, reportLabels, showMore } from '../labels.js';
import { Page, Specimen } from '../layout.js';

const onOpenFile = fn();
const onChoose = fn();

const meta = {
  title: '에이전트/결과',
  beforeEach: () => {
    for (const mock of [onOpenFile, onChoose, onCopy]) mock.mockClear();
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col flex-nowrap items-stretch';
const longText =
  '신청 내용을 끝까지 확인했습니다. 주소와 연락처는 저장된 정보와 같았고, 첨부한 서류 두 개는 모두 읽을 수 있는 상태였습니다. 처리 기간은 영업일 기준 사흘이며 결과는 문자로 온다고 안내되어 있습니다.';

const report = (
  <ReportCard
    status="success"
    statusLabel="완료"
    title="도서관 회원증 재발급을 신청했습니다"
    labels={reportLabels}
    copy={copy}
    sections={[
      {
        heading: '신청 결과',
        status: '접수 완료',
        facts: [
          { label: '접수번호', value: 'LIB-2026-01234', copyable: true },
          { label: '수수료', value: '2,000원', emphasis: true },
          { label: '받는 곳', value: '중앙 도서관 1층' },
        ],
        notes: ['신분증을 가져가야 합니다.'],
      },
      { heading: '확인한 내용', facts: [], notes: [longText, '연체된 책은 없습니다.'] },
    ]}
  />
);

export const Reports: Story = {
  name: 'ReportCard',
  render: () => (
    <Page>
      <Specimen name="완료" className={column}>
        {report}
      </Specimen>
      <Specimen name="일부 완료, 짧음" className={column}>
        <ReportCard
          status="partial"
          statusLabel="일부 완료"
          title="사진 248장 중 245장을 옮겼습니다"
          labels={reportLabels}
          sections={[{ facts: [{ label: '남은 사진', value: '3장' }] }]}
        />
      </Specimen>
      <Specimen name="실패, 긴 글" className={column}>
        <ReportCard
          status="failed"
          statusLabel="실패"
          title="예약하지 못했습니다"
          labels={reportLabels}
          sections={[{ facts: [], notes: [longText] }]}
        />
      </Specimen>
    </Page>
  ),
};

export const ReportFolding: Story = {
  name: 'ReportCard 펼치기와 복사',
  render: () => <Page>{report}</Page>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('LIB-2026-01234')).toBeVisible();
    await expect(canvas.queryByText('연체된 책은 없습니다.')).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: '자세히 보기' }));
    await expect(canvas.getByText('연체된 책은 없습니다.')).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: '접수번호 복사' }));
    await expect(onCopy).toHaveBeenCalledWith('LIB-2026-01234');
    await expect(await canvas.findByText('복사했습니다')).toBeInTheDocument();
  },
};

export const Facts: Story = {
  name: 'FactsCard',
  render: () => (
    <Page>
      <Specimen name="짧음" className={column}>
        <FactsCard
          title="기차표"
          labels={showMore}
          copy={copy}
          facts={[
            { label: '예약번호', value: '8204-1177', copyable: true },
            { label: '출발', value: '오전 9:05' },
            { label: '요금', value: '59,800원', emphasis: true },
          ]}
        />
      </Specimen>
      <Specimen name="긴 글" className={column}>
        <FactsCard labels={showMore} facts={[{ label: '안내', value: longText }]} />
      </Specimen>
      <Specimen name="많은 항목" className={column}>
        <FactsCard
          labels={showMore}
          facts={Array.from({ length: 20 }, (_, index) => ({
            label: `항목 ${String(index + 1)}`,
            value: `${String((index + 1) * 10)}개`,
          }))}
        />
      </Specimen>
    </Page>
  ),
};

export const Tables: Story = {
  name: 'DataTable',
  render: () => (
    <Page>
      <Specimen name="비교, 강조한 행" className={column}>
        <DataTable
          title="요금제 비교"
          label="요금제 비교"
          labels={showMore}
          columns={[
            { label: '요금제' },
            { label: '용량', align: 'end' },
            { label: '월 요금', align: 'end' },
          ]}
          rows={[
            ['기본', '100GB', '2,400원'],
            ['표준', '200GB', '3,700원'],
            ['고급', '2TB', '11,900원'],
          ]}
          highlight={{ row: 1, label: '추천' }}
        />
      </Specimen>
      <Specimen name="열이 많으면 옆으로 밀기" className={column}>
        <DataTable
          label="월별 지출"
          labels={showMore}
          columns={['분류', '9월', '10월', '11월', '12월', '합계'].map((label, index) => ({
            label,
            align: index === 0 ? 'start' : 'end',
          }))}
          rows={[
            ['식비', '412,000', '398,500', '430,200', '377,900', '1,618,600'],
            ['교통', '62,000', '58,400', '71,300', '66,100', '257,800'],
          ]}
        />
      </Specimen>
      <Specimen name="많은 행" className={column}>
        <DataTable
          label="사진 목록"
          labels={showMore}
          columns={[{ label: '폴더' }, { label: '사진', align: 'end' }]}
          rows={Array.from({ length: 30 }, (_, index) => [
            `폴더 ${String(index + 1)}`,
            `${String(index * 7 + 3)}장`,
          ])}
        />
      </Specimen>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '22개 더 보기' }));
    await expect(canvas.getByText('폴더 30')).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: '접기' }));
    await expect(canvas.queryByText('폴더 30')).not.toBeInTheDocument();
  },
};

export const Notices: Story = {
  name: 'NoticeCard',
  render: () => (
    <Page className="gap-3">
      <NoticeCard tone="info" title="결과는 문자로 옵니다" />
      <NoticeCard tone="warning" title="1월 3일까지 찾아가야 합니다">
        기한이 지나면 다시 신청해야 하고 수수료도 다시 냅니다.
      </NoticeCard>
      <NoticeCard tone="danger" title="되돌릴 수 없습니다">
        {longText}
      </NoticeCard>
    </Page>
  ),
};

const file = (id: string, name: string, mime: string, description: string) => ({
  id,
  name,
  mime,
  description,
});

export const FilesAndLinks: Story = {
  name: 'FilesCard, LinksCard, ChoiceChips',
  render: () => (
    <Page>
      <Specimen name="FilesCard" className={column}>
        <FilesCard
          label="만든 파일"
          labels={showMore}
          onOpen={onOpenFile}
          files={[
            file('1', '회의록 요약.pdf', 'application/pdf', '182KB'),
            file('2', '화이트보드.jpg', 'image/jpeg', '2.4MB'),
            file('3', '지출.xlsx', 'application/vnd.ms-excel', '38KB'),
            file('4', '원본.zip', 'application/zip', '12MB'),
            file('5', '설정.json', 'application/json', '2KB'),
            file('6', '메모.txt', 'text/plain', '1KB'),
            file('7', '녹음.m4a', 'audio/mp4', '8.1MB'),
          ]}
        />
      </Specimen>
      <Specimen name="LinksCard: https가 아니면 누를 수 없음" className={column}>
        <LinksCard
          label="참고한 페이지"
          labels={showMore}
          links={[
            {
              title: '회원증 재발급 안내',
              url: 'https://library.example/card/reissue',
              description: '필요한 서류와 수수료',
            },
            { title: '열 수 없는 주소', url: 'javascript:alert(1)' },
          ]}
        />
      </Specimen>
      <Specimen name="ChoiceChips" className={column}>
        <ChoiceChips
          prompt="이어서 할까요?"
          onChoose={onChoose}
          options={[
            { id: 'mail', label: '메일로 보내기' },
            { id: 'calendar', label: '일정에 추가' },
            { id: 'print', label: '인쇄용으로 바꾸기' },
          ]}
        />
        <ChoiceChips
          prompt="이미 고른 제안입니다."
          onChoose={onChoose}
          disabled
          options={[{ id: 'mail', label: '메일로 보내기' }]}
        />
      </Specimen>
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '회의록 요약.pdf' }));
    await expect(onOpenFile).toHaveBeenCalledWith('1');
    await expect(canvas.getAllByRole('link')).toHaveLength(1);
    await userEvent.click(canvas.getByRole('button', { name: '일정에 추가' }));
    await expect(onChoose).toHaveBeenCalledWith('calendar');
  },
};

const line = (kind: DiffLine['kind'], number: number, text: string): DiffLine => ({
  kind,
  number,
  text,
});

export const Diffs: Story = {
  name: 'DiffView',
  render: () => (
    <Page className="gap-3">
      <DiffView
        path="블로그/2026/여행기.md"
        change="modified"
        changeLabel="수정"
        additions={2}
        deletions={1}
        labels={showMore}
        hunks={[
          {
            lines: [
              line('context', 11, '첫째 날은 바다를 봤다.'),
              line('removed', 12, '날씨가 않좋았다.'),
              line('added', 12, '날씨가 안 좋았다.'),
            ],
          },
          { lines: [line('context', 40, ''), line('added', 41, '    다음에는 산에 가고 싶다.')] },
        ]}
      />
      <DiffView
        path="목록.csv"
        change="added"
        changeLabel="추가"
        additions={120}
        deletions={0}
        labels={showMore}
        hunks={[
          {
            lines: Array.from({ length: 120 }, (_, index) =>
              line('added', index + 1, `사진-${String(index + 1)}.jpg,2026-03`),
            ),
          },
        ]}
      />
      <DiffView
        path="설정/.env"
        change="modified"
        changeLabel="수정"
        additions={0}
        deletions={0}
        labels={showMore}
        note="비밀 값이 있을 수 있어 내용을 보여 주지 않아요."
      />
      <DiffView
        path="임시.txt"
        change="deleted"
        changeLabel="삭제"
        additions={0}
        deletions={1}
        labels={showMore}
        hunks={[{ lines: [line('removed', 1, '지워도 되는 메모')] }]}
      />
      <DiffView
        path="사진/바다.jpg"
        change="renamed"
        changeLabel="이름 변경"
        additions={0}
        deletions={0}
        labels={showMore}
      />
    </Page>
  ),
};
