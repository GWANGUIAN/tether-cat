import { DotsThreeIcon, MagnifyingGlassIcon, PlusIcon, StopIcon } from '@phosphor-icons/react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { IconButton } from '@tethercat/ui';
import { Page, Specimen } from '../layout.js';

const meta = {
  title: '컴포넌트/IconButton',
  component: IconButton,
  args: { label: '검색', icon: <MagnifyingGlassIcon weight="bold" /> },
} satisfies Meta<typeof IconButton>;
export default meta;

export const States: StoryObj<typeof meta> = {
  name: '모든 상태',
  render: () => (
    <Page>
      {(['ghost', 'secondary', 'primary', 'danger'] as const).map((variant) => {
        const props = {
          variant,
          label: '새 대화',
          icon: variant === 'danger' ? <StopIcon weight="fill" /> : <PlusIcon weight="bold" />,
        };
        return (
          <Specimen key={variant} name={`${variant}: 기본, 올림, 누름, 포커스, 비활성`}>
            <IconButton {...props} />
            <IconButton {...props} className="is-hovered" />
            <IconButton {...props} className="is-pressed" />
            <IconButton {...props} className="is-focused" />
            <IconButton {...props} disabled />
          </Specimen>
        );
      })}
      <Specimen name="크기: sm(누르는 영역 44px), md, lg">
        {(['sm', 'md', 'lg'] as const).map((size) => (
          <IconButton
            key={size}
            size={size}
            variant="secondary"
            label={`더 보기 ${size}`}
            icon={<DotsThreeIcon weight="bold" />}
          />
        ))}
      </Specimen>
    </Page>
  ),
};
