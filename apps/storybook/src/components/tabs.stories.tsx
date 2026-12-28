import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@tethercat/ui';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const meta = { title: '컴포넌트/Tabs' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const renderTabs = () => (
  <Page>
    <Specimen name="기본, 비활성">
      <Tabs defaultValue="result" className="min-w-0">
        <TabsList aria-label="작업 상세" data-allow-scroll-x>
          <TabsTrigger value="result">결과</TabsTrigger>
          <TabsTrigger value="steps">과정</TabsTrigger>
          <TabsTrigger value="files">변경 파일</TabsTrigger>
          <TabsTrigger value="captures" disabled>
            화면
          </TabsTrigger>
        </TabsList>
        <TabsContent value="result">사진 248장을 날짜별 폴더로 옮겼습니다.</TabsContent>
        <TabsContent value="steps">38단계를 4분 12초 동안 진행했습니다.</TabsContent>
        <TabsContent value="files">바뀐 파일이 없습니다.</TabsContent>
      </Tabs>
    </Specimen>
    <Specimen name="포커스">
      <Tabs defaultValue="light">
        <TabsList aria-label="테마">
          <TabsTrigger value="light" className="is-focused">
            라이트
          </TabsTrigger>
          <TabsTrigger value="dark">다크</TabsTrigger>
        </TabsList>
        <TabsContent value="light">밝은 화면을 씁니다.</TabsContent>
        <TabsContent value="dark">어두운 화면을 씁니다.</TabsContent>
      </Tabs>
    </Specimen>
  </Page>
);

export const States: Story = {
  name: '모든 상태',
  render: renderTabs,
};

export const Keyboard: Story = {
  name: '키보드로 옮기기',
  render: renderTabs,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: '결과' }));
    await userEvent.keyboard('{ArrowRight}');
    await expect(canvas.getByRole('tab', { name: '과정' })).toHaveFocus();
    await waitFor(() => expect(canvas.getByText(/38단계/)).toBeVisible());
    // 쓸 수 없는 탭은 건너뜁니다.
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await expect(canvas.getByRole('tab', { name: '결과' })).toHaveFocus();
  },
};
