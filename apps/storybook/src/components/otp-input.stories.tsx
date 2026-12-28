import type { Meta, StoryObj } from '@storybook/react-vite';
import { OtpInput } from '@tethercat/ui';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Page } from '../layout.js';

const meta = {
  title: '컴포넌트/OtpInput',
  component: OtpInput,
  args: {
    label: '연결 코드',
    getCellLabel: (position, length) => `${String(length)}자리 중 ${String(position)}번째`,
    onValueChange: fn(),
  },
} satisfies Meta<typeof OtpInput>;
export default meta;
type Story = StoryObj<typeof meta>;

export const States: Story = {
  name: '모든 상태',
  render: (args) => (
    <Page>
      <OtpInput {...args} hint="PC 화면에 보이는 숫자 6자리입니다." />
      <OtpInput {...args} label="입력 중" defaultValue="482" />
      <OtpInput
        {...args}
        label="오류"
        defaultValue="482913"
        error="코드가 맞지 않습니다. PC 화면을 다시 확인해 주세요."
      />
      <OtpInput {...args} label="비활성" defaultValue="482913" disabled />
      <OtpInput {...args} label="4자리" length={4} />
    </Page>
  ),
};

export const TypeAndPaste: Story = {
  name: '입력과 붙여넣기',
  render: (args) => (
    <Page>
      <OtpInput {...args} />
    </Page>
  ),
  play: async ({ canvasElement, args }) => {
    const cells = within(canvasElement).getAllByRole('textbox');
    const [first, second] = cells;
    if (!first || !second) throw new Error('칸을 찾지 못했습니다.');
    await userEvent.click(first);
    await userEvent.keyboard('4');
    await expect(second).toHaveFocus();
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(first);
    await userEvent.paste('482913');
    await expect(args.onValueChange).toHaveBeenLastCalledWith('482913');
    await expect(cells.at(-1)).toHaveValue('3');
  },
};
