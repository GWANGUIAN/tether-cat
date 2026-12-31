import {
  describeMoment,
  type FileRef,
  type RequestOutcome,
  type RoomState,
  type TimelineItem,
} from '@tethercat/protocol';
import { t } from '../messages/index.js';

type ItemOf<K extends TimelineItem['kind']> = Extract<TimelineItem, { kind: K }>;

const outcomes: Record<RequestOutcome, string> = {
  allowed: t('export.allowed'),
  denied: t('export.denied'),
  answered: t('export.answered'),
  submitted: t('export.entered'),
  cancelled: t('export.canceled'),
  expired: t('export.timed-out'),
};

const changes = {
  added: t('export.new-file'),
  modified: t('export.edited'),
  deleted: t('export.deleted'),
  renamed: t('export.renamed'),
};

/**
 * 대화를 앱 없이도 읽을 수 있는 글로 만듭니다. 파일의 내용과 작업 과정은 넣지 않고, 첨부 파일과 바뀐
 * 파일은 이름만 적습니다.
 */
export function roomToMarkdown(
  title: string,
  room: Pick<RoomState, 'items' | 'runs'>,
  timeZone: string,
): string {
  const blocks = room.items.flatMap((item) => {
    const text = writeItem(item, room.runs);
    if (text === undefined) return [];
    const isMessage = item.kind === 'user' || item.kind === 'assistant';
    if (!isMessage) return [text];
    const from = item.kind === 'user' ? t('export.me') : 'Claude';
    return [`## ${from} · ${describeMoment(item.ts, timeZone)}`, text];
  });
  return `${[`# ${title.replaceAll(/\s+/gu, ' ').trim()}`, ...blocks].join('\n\n')}\n`;
}

function writeItem(item: TimelineItem, runs: RoomState['runs']): string | undefined {
  switch (item.kind) {
    case 'user':
      return writeMessage(item);
    case 'assistant':
      return item.markdown.trim();
    case 'card':
      return item.card.fallbackText;
    case 'request':
      return writeRequest(item);
    case 'files':
      return item.files
        .map(({ path, change }) => {
          const undone = item.undone.includes(path) ? t('export.undone') : '';
          return t('export.changed-file-path-change-undone', {
            path,
            change: changes[change],
            undone,
          });
        })
        .join('\n');
    case 'image':
      return t('export.image-alt', { alt: item.alt });
    case 'run': {
      const error = runs[item.runId]?.error;
      return error && quote(error.message);
    }
    case 'unknown':
      return item.fallbackText;
  }
}

function writeMessage({ text, attachments, delivery }: ItemOf<'user'>): string | undefined {
  if (delivery === 'cancelled') return quote(t('export.this-message-was-not-delivered'));
  const files = attachments
    .map(({ name }: FileRef) => t('export.attachment-name', { name }))
    .join('\n');
  return [text.trim(), files].filter(Boolean).join('\n\n');
}

/** 로그인 값은 이벤트에 없습니다. 입력했다는 것만 적습니다. */
function writeRequest({ request, outcome, answers, note }: ItemOf<'request'>): string {
  const result = outcome === undefined ? t('export.waiting-for-answer') : outcomes[outcome];
  if (request.type === 'secret.requested')
    return quote(t('export.sign-in-to-host-result', { host: request.host, result }));
  if (request.type === 'approval.requested') {
    return quote([`${request.title} — ${result}`, note].filter(Boolean).join('\n'));
  }
  return quote(
    request.questions
      .map(({ id, text }) => `${text} — ${answers?.[id]?.join(', ') ?? result}`)
      .join('\n'),
  );
}

const quote = (text: string): string =>
  text
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
