/** 누르거나 입력하는 요소의 크기입니다. 높이는 36, 44, 52px이고 누르는 영역은 모두 44px 이상입니다. PC의 `compact`에서는 32, 36, 44px입니다. */
export type ControlSize = 'sm' | 'md' | 'lg';

/** 상태의 뜻입니다. 색 이름이 아니라 이 이름으로 고릅니다. `accent`는 승인처럼 사용자가 할 일이 있을 때 씁니다. */
export type Tone = 'neutral' | 'primary' | 'accent' | 'success' | 'danger';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export const buttonVariantClass: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-on-primary hover:bg-[color-mix(in_oklab,var(--color-primary),var(--color-text)_12%)]',
  secondary:
    'bg-surface-strong text-text hover:bg-[color-mix(in_oklab,var(--color-surface-strong),var(--color-text)_7%)]',
  ghost: 'bg-transparent text-text hover:bg-surface-strong',
  danger:
    'bg-danger text-on-danger hover:bg-[color-mix(in_oklab,var(--color-danger),var(--color-text)_12%)]',
};

export const softToneClass: Record<Tone, string> = {
  neutral: 'bg-surface-strong text-text',
  primary: 'bg-primary-soft text-primary-strong',
  accent: 'bg-accent-soft text-accent-strong',
  success: 'bg-success-soft text-success-strong',
  danger: 'bg-danger-soft text-danger-strong',
};

export const solidToneClass: Record<Tone, string> = {
  neutral: 'bg-text text-bg',
  primary: 'bg-primary text-on-primary',
  accent: 'bg-accent text-on-accent',
  success: 'bg-success text-on-success',
  danger: 'bg-danger text-on-danger',
};
