import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Button } from '../button.js';
import { Checkbox } from '../checkbox.js';
import { RadioGroup } from '../radio-group.js';
import { TextField } from '../text-field.js';
import { FactList } from './fact-list.js';
import { RequestCard } from './request-card.js';

export interface QuestionItem {
  id: string;
  text: string;
  options: readonly { label: string; description?: string | undefined }[];
  multiSelect: boolean;
  /** 직접 입력할 수 있습니다. */
  allowText: boolean;
}

/** 질문 id마다 고른 항목의 이름이나 직접 쓴 글입니다. */
export type QuestionAnswers = Record<string, string[]>;

export type QuestionState =
  'pending' | 'checking' | 'submitting' | 'answered' | 'cancelled' | 'expired';

export interface QuestionCardProps {
  eyebrow: string;
  title: string;
  questions: readonly QuestionItem[];
  state: QuestionState;
  statusText: string;
  labels: { submit: string; customText: string; customPlaceholder: string };
  onSubmit: (answers: QuestionAnswers) => void;
  /** 답한 뒤에 보여 줄 내용입니다. */
  answers?: QuestionAnswers | undefined;
  className?: string;
}

interface Draft {
  selected: readonly string[];
  text: string;
}

const emptyDraft: Draft = { selected: [], text: '' };

export function QuestionCard({
  eyebrow,
  title,
  questions,
  state,
  statusText,
  labels,
  onSubmit,
  answers,
  className,
}: QuestionCardProps) {
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>({});
  const isOpen = state === 'pending' || state === 'checking' || state === 'submitting';
  const draftOf = (id: string) => drafts[id] ?? emptyDraft;
  const isComplete = questions.every(({ id }) => toAnswer(draftOf(id)).length > 0);

  return (
    <RequestCard
      tone={isOpen ? 'accent' : 'neutral'}
      icon={<ChatCircleDotsIcon weight="fill" />}
      eyebrow={eyebrow}
      title={title}
      statusText={statusText}
      className={className}
      footer={
        isOpen && (
          <Button
            block
            loading={state === 'submitting'}
            disabled={state === 'checking' || !isComplete}
            onClick={() => {
              onSubmit(Object.fromEntries(questions.map(({ id }) => [id, toAnswer(draftOf(id))])));
            }}
          >
            {labels.submit}
          </Button>
        )
      }
    >
      {isOpen && (
        <div className="flex min-w-0 flex-col gap-5">
          {questions.map((question) => (
            <Question
              key={question.id}
              question={question}
              draft={draftOf(question.id)}
              disabled={state !== 'pending'}
              labels={labels}
              onChange={(draft) => {
                setDrafts((current) => ({ ...current, [question.id]: draft }));
              }}
            />
          ))}
        </div>
      )}
      {state === 'answered' && answers && (
        <FactList
          facts={questions.map(({ id, text }) => ({
            label: text,
            value: answers[id]?.join(', ') ?? '',
          }))}
        />
      )}
    </RequestCard>
  );
}

function toAnswer({ selected, text }: Draft): string[] {
  const written = text.trim();
  return written === '' ? [...selected] : [...selected, written];
}

function Question({
  question,
  draft,
  disabled,
  labels,
  onChange,
}: {
  question: QuestionItem;
  draft: Draft;
  disabled: boolean;
  labels: QuestionCardProps['labels'];
  onChange: (draft: Draft) => void;
}) {
  const { text, options, multiSelect, allowText } = question;
  const hasOptions = options.length > 0;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {hasOptions && multiSelect && (
        <fieldset disabled={disabled} className="min-w-0">
          <legend className="px-1 text-label font-semibold">{text}</legend>
          <div className="flex flex-col px-1 pt-1">
            {options.map(({ label, description }) => (
              <Checkbox
                key={label}
                label={label}
                description={description}
                disabled={disabled}
                checked={draft.selected.includes(label)}
                onCheckedChange={(checked) => {
                  // 고른 순서가 아니라 보이는 순서로 답합니다.
                  const isSelected = (option: string) =>
                    option === label ? checked === true : draft.selected.includes(option);
                  onChange({
                    ...draft,
                    selected: options.map((option) => option.label).filter(isSelected),
                  });
                }}
              />
            ))}
          </div>
        </fieldset>
      )}
      {hasOptions && !multiSelect && (
        <RadioGroup
          label={text}
          disabled={disabled}
          value={draft.selected[0] ?? ''}
          options={options.map(({ label, description }) => ({ value: label, label, description }))}
          onValueChange={(value) => {
            onChange({ selected: [value], text: '' });
          }}
        />
      )}
      {allowText && (
        <TextField
          label={hasOptions ? `${text} ${labels.customText}` : text}
          hideLabel={hasOptions}
          placeholder={labels.customPlaceholder}
          disabled={disabled}
          value={draft.text}
          onChange={(event) => {
            // 하나만 고르는 질문에서는 직접 쓴 글이 고른 항목을 대신합니다.
            onChange({ selected: multiSelect ? draft.selected : [], text: event.target.value });
          }}
        />
      )}
    </div>
  );
}
