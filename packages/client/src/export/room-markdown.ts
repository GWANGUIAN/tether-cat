import { tr } from '@tethercat/i18n';
import {
  describeMoment,
  type FileRef,
  type RequestOutcome,
  type RoomState,
  type TimelineItem,
} from '@tethercat/protocol';

type ItemOf<K extends TimelineItem['kind']> = Extract<TimelineItem, { kind: K }>;

const outcomes: Record<RequestOutcome, string> = {
  allowed: tr('허용', 'Allowed'),
  denied: tr('거절', 'Denied'),
  answered: tr('답함', 'Answered'),
  submitted: tr('입력함', 'Entered'),
  cancelled: tr('취소', 'Canceled'),
  expired: tr('시간 초과', 'Timed out'),
};

const changes = {
  added: tr('새 파일', 'New file'),
  modified: tr('수정', 'Edited'),
  deleted: tr('삭제', 'Deleted'),
  renamed: tr('이름 변경', 'Renamed'),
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
    const from = item.kind === 'user' ? tr('나', 'Me') : 'Claude';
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
          const undone = item.undone.includes(path) ? tr(', 되돌림', ', undone') : '';
          return tr(
            `- 바뀐 파일: \`${path}\` (${changes[change]}${undone})`,
            `- Changed file: \`${path}\` (${changes[change]}${undone})`,
          );
        })
        .join('\n');
    case 'image':
      return tr(`- 이미지: ${item.alt}`, `- Image: ${item.alt}`);
    case 'run': {
      const error = runs[item.runId]?.error;
      return error && quote(error.message);
    }
    case 'unknown':
      return item.fallbackText;
  }
}

function writeMessage({ text, attachments, delivery }: ItemOf<'user'>): string | undefined {
  if (delivery === 'cancelled')
    return quote(tr('전달하지 않은 메시지입니다.', 'This message was not delivered.'));
  const files = attachments
    .map(({ name }: FileRef) => tr(`- 첨부 파일: ${name}`, `- Attachment: ${name}`))
    .join('\n');
  return [text.trim(), files].filter(Boolean).join('\n\n');
}

/** 로그인 값은 이벤트에 없습니다. 입력했다는 것만 적습니다. */
function writeRequest({ request, outcome, answers, note }: ItemOf<'request'>): string {
  const result =
    outcome === undefined ? tr('답을 기다리는 중', 'Waiting for an answer') : outcomes[outcome];
  if (request.type === 'secret.requested')
    return quote(
      tr(`${request.host} 로그인 — ${result}`, `Sign in to ${request.host} — ${result}`),
    );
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
