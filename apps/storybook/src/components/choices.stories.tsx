import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox, RadioGroup, Switch } from '@tethercat/ui';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const meta = { title: '컴포넌트/Switch, Checkbox, RadioGroup' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col items-stretch gap-1';

const permissions = [
  { value: 'ask', label: '항상 물어보기', description: '파일을 바꾸기 전에 매번 확인합니다.' },
  { value: 'edit', label: '파일 수정은 허용', description: '삭제와 발송은 계속 확인합니다.' },
  { value: 'plan', label: '계획만 세우기' },
];

export const States: Story = {
  name: '모든 상태',
  render: () => (
    <Page>
      <Specimen name="Switch: 꺼짐, 켜짐, 포커스, 비활성" className={column}>
        <Switch label="작업 완료 알림" description="작업이 끝나면 폰으로 알려 드립니다." />
        <Switch label="승인 요청 알림" defaultChecked />
        <Switch label="포커스" defaultChecked className="[&_button]:outline-focus" />
        <Switch label="비활성, 꺼짐" disabled />
        <Switch label="비활성, 켜짐" disabled defaultChecked />
      </Specimen>
      <Specimen
        name="Checkbox: 선택 안 함, 선택, 일부 선택, 포커스, 오류, 비활성"
        className={column}
      >
        <Checkbox label="하위 폴더 포함" />
        <Checkbox
          label="이 폴더 기억하기"
          description="다음 대화에서 바로 고를 수 있습니다."
          defaultChecked
        />
        <Checkbox label="모든 파일" defaultChecked="indeterminate" />
        <Checkbox label="포커스" className="[&_button]:outline-focus" />
        <Checkbox label="위 내용을 확인했습니다" invalid />
        <Checkbox label="비활성" disabled defaultChecked />
      </Specimen>
      <Specimen name="RadioGroup: 기본, 오류, 비활성" className="flex-col items-stretch gap-6">
        <RadioGroup label="작업 권한" options={permissions} defaultValue="ask" />
        <RadioGroup label="오류" options={permissions} error="권한을 하나 골라 주세요." />
        <RadioGroup label="비활성" options={permissions} defaultValue="plan" disabled />
      </Specimen>
    </Page>
  ),
};

function Controlled() {
  const [isOn, setIsOn] = useState(false);
  return (
    <Page>
      <Switch
        label="작업 완료 알림"
        description="작업이 끝나면 알려 드립니다."
        checked={isOn}
        onCheckedChange={setIsOn}
      />
      <Checkbox label="하위 폴더 포함" />
      <RadioGroup label="작업 권한" options={permissions} defaultValue="ask" />
    </Page>
  );
}

export const Keyboard: Story = {
  name: '글을 누르거나 키보드로 고르기',
  render: () => <Controlled />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole('switch', { name: '작업 완료 알림' });
    await expect(toggle).toHaveAccessibleDescription('작업이 끝나면 알려 드립니다.');
    await userEvent.click(canvas.getByText('작업 완료 알림'));
    await expect(toggle).toBeChecked();

    const checkbox = canvas.getByRole('checkbox', { name: '하위 폴더 포함' });
    checkbox.focus();
    await userEvent.keyboard(' ');
    await expect(checkbox).toBeChecked();

    canvas.getByRole('radio', { name: '항상 물어보기' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(canvas.getByRole('radio', { name: '파일 수정은 허용' })).toHaveFocus();
  },
};
