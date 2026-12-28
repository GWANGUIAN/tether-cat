import type { Meta, StoryObj } from '@storybook/react-vite';
import { Select, type SelectProps } from '@tethercat/ui';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { openPopupA11y } from '../a11y-exceptions.js';
import { Page } from '../layout.js';

const options = [
  { value: 'smart', label: '똑똑하게', description: '어려운 작업에 알맞습니다.' },
  { value: 'balanced', label: '균형 있게', description: '대부분의 작업에 알맞습니다.' },
  { value: 'fast', label: '빠르게' },
  { value: 'offline', label: 'PC에서만', disabled: true },
];

const meta = {
  title: '컴포넌트/Select',
  component: Select,
  args: { label: '답변 방식', options, placeholder: '골라 주세요' },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

export const States: Story = {
  name: '모든 상태',
  render: (args) => (
    <Page className="gap-5">
      <Select {...args} />
      <Select {...args} label="선택됨" defaultValue="balanced" hint="대화마다 바꿀 수 있습니다." />
      <Select
        {...args}
        label="포커스"
        defaultValue="fast"
        className="[&>button]:bg-bg [&>button]:outline-focus"
      />
      <Select {...args} label="오류" error="답변 방식을 골라 주세요." />
      <Select {...args} label="비활성" defaultValue="smart" disabled />
    </Page>
  ),
};

const renderSelect = (args: SelectProps) => (
  <Page>
    <Select {...args} defaultValue="balanced" />
  </Page>
);

export const Keyboard: Story = {
  name: '키보드로 열고 닫기',
  render: renderSelect,
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('combobox', { name: '답변 방식' });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    await screen.findByRole('listbox');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    await expect(trigger).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('option', { name: /균형 있게/ })).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(trigger).toHaveTextContent('빠르게');
  },
};

export const Open: Story = {
  name: '열린 모습',
  parameters: openPopupA11y,
  render: renderSelect,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('combobox'));
    await screen.findByRole('listbox');
  },
};
