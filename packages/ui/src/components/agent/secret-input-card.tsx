import { EyeIcon, EyeSlashIcon, LockKeyIcon } from '@phosphor-icons/react';
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '../button.js';
import { IconButton } from '../icon-button.js';
import { TextField } from '../text-field.js';
import { RequestCard } from './request-card.js';

export interface SecretFieldItem {
  name: string;
  label: string;
  kind: 'text' | 'password' | 'otp';
}

export type SecretInputState =
  'pending' | 'checking' | 'submitting' | 'submitted' | 'cancelled' | 'expired';

export interface SecretInputCardProps {
  eyebrow: string;
  /** 값을 입력할 사이트의 실제 도메인입니다. */
  host: string;
  reason: string;
  fields: readonly SecretFieldItem[];
  state: SecretInputState;
  statusText: string;
  labels: {
    submit: string;
    cancel: string;
    required: string;
    getShow: (field: string) => string;
    getHide: (field: string) => string;
  };
  /** 값은 이 호출로 한 번만 나갑니다. 받은 쪽도 저장하거나 기록하지 않습니다. */
  onSubmit: (values: Record<string, string>) => void;
  onCancel: () => void;
  /** 이 기기에서 값을 받지 않을 때 넣습니다. 입력란 대신 다른 방법을 안내합니다. */
  elsewhere?: { text: string; label: string; onSelect: () => void };
  className?: string;
}

/**
 * 로그인 값을 받습니다. 값을 React 상태에 두지 않습니다. 상태로 두면 React가 `value` 속성에 적어
 * 화면을 저장하거나 오류를 기록하는 도구에 남을 수 있습니다. 보내는 즉시 입력란도 비웁니다.
 */
export function SecretInputCard({
  eyebrow,
  host,
  reason,
  fields,
  state,
  statusText,
  labels,
  onSubmit,
  onCancel,
  elsewhere,
  className,
}: SecretInputCardProps) {
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  const [attempt, setAttempt] = useState(0);
  const isOpen = state === 'pending' || state === 'checking' || state === 'submitting';
  const isDisabled = state !== 'pending';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isDisabled) return;
    const empty = fields.filter(({ name }) => !inputs.current.get(name)?.value);
    setMissing(new Set(empty.map(({ name }) => name)));
    const [firstEmpty] = empty;
    if (firstEmpty) {
      inputs.current.get(firstEmpty.name)?.focus();
      return;
    }
    const values = Object.fromEntries(
      fields.map(({ name }) => [name, inputs.current.get(name)?.value ?? '']),
    );
    for (const input of inputs.current.values()) input.value = '';
    // 보이게 해 둔 비밀번호를 다시 가립니다.
    setAttempt(attempt + 1);
    onSubmit(values);
  };

  return (
    <RequestCard
      tone={isOpen ? 'accent' : 'neutral'}
      icon={<LockKeyIcon weight="fill" />}
      eyebrow={eyebrow}
      title={host}
      statusText={statusText}
      className={className}
    >
      <p className="text-label">{reason}</p>
      {isOpen && elsewhere && (
        <>
          <p className="text-label text-text-muted">{elsewhere.text}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Button variant="secondary" className="flex-1" disabled={isDisabled} onClick={onCancel}>
              {labels.cancel}
            </Button>
            <Button className="flex-1" disabled={isDisabled} onClick={elsewhere.onSelect}>
              {elsewhere.label}
            </Button>
          </div>
        </>
      )}
      {isOpen && !elsewhere && (
        <form noValidate autoComplete="off" onSubmit={submit} className="flex flex-col gap-3">
          {fields.map((field) => (
            <SecretField
              key={`${field.name}-${String(attempt)}`}
              field={field}
              disabled={isDisabled}
              error={missing.has(field.name) ? labels.required : undefined}
              labels={labels}
              inputRef={(input) => {
                if (input) inputs.current.set(field.name, input);
                else inputs.current.delete(field.name);
              }}
            />
          ))}
          <div className="mt-1 flex flex-wrap gap-2">
            <Button variant="secondary" className="flex-1" disabled={isDisabled} onClick={onCancel}>
              {labels.cancel}
            </Button>
            <Button
              type="submit"
              className="flex-1"
              loading={state === 'submitting'}
              disabled={state === 'checking'}
            >
              {labels.submit}
            </Button>
          </div>
        </form>
      )}
    </RequestCard>
  );
}

function SecretField({
  field,
  disabled,
  error,
  labels,
  inputRef,
}: {
  field: SecretFieldItem;
  disabled: boolean;
  error: string | undefined;
  labels: SecretInputCardProps['labels'];
  inputRef: (input: HTMLInputElement | null) => void;
}) {
  const [isVisible, setIsVisible] = useState(false);
  const isPassword = field.kind === 'password';
  return (
    <TextField
      ref={inputRef}
      label={field.label}
      type={isPassword && !isVisible ? 'password' : 'text'}
      disabled={disabled}
      error={error}
      autoComplete={field.kind === 'otp' ? 'one-time-code' : 'off'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      {...(field.kind === 'otp' && { inputMode: 'numeric' })}
      {...(isPassword && {
        trailing: (
          <IconButton
            size="sm"
            label={isVisible ? labels.getHide(field.label) : labels.getShow(field.label)}
            icon={isVisible ? <EyeSlashIcon /> : <EyeIcon />}
            disabled={disabled}
            onClick={() => {
              setIsVisible(!isVisible);
            }}
          />
        ),
      })}
    />
  );
}
