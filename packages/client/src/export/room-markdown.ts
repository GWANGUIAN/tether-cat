import {
  describeMoment,
  type FileRef,
  type RequestOutcome,
  type RoomState,
  type TimelineItem,
} from '@tethercat/protocol';

type ItemOf<K extends TimelineItem['kind']> = Extract<TimelineItem, { kind: K }>;

const outcomes: Record<RequestOutcome, string> = {
  allowed: '허용',
  denied: '거절',
  answered: '답함',
  submitted: '입력함',
  cancelled: '취소',
  expired: '시간 초과',
};

const changes = { added: '새 파일', modified: '수정', deleted: '삭제', renamed: '이름 변경' };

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
    const from = item.kind === 'user' ? '나' : 'Claude';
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
          const undone = item.undone.includes(path) ? ', 되돌림' : '';
          return `- 바뀐 파일: \`${path}\` (${changes[change]}${undone})`;
        })
        .join('\n');
    case 'image':
      return `- 이미지: ${item.alt}`;
    case 'run': {
      const error = runs[item.runId]?.error;
      return error && quote(error.message);
    }
    case 'unknown':
      return item.fallbackText;
  }
}

function writeMessage({ text, attachments, delivery }: ItemOf<'user'>): string | undefined {
  if (delivery === 'cancelled') return quote('전달하지 않은 메시지입니다.');
  const files = attachments.map(({ name }: FileRef) => `- 첨부 파일: ${name}`).join('\n');
  return [text.trim(), files].filter(Boolean).join('\n\n');
}

/** 로그인 값은 이벤트에 없습니다. 입력했다는 것만 적습니다. */
function writeRequest({ request, outcome, answers, note }: ItemOf<'request'>): string {
  const result = outcome === undefined ? '답을 기다리는 중' : outcomes[outcome];
  if (request.type === 'secret.requested') return quote(`${request.host} 로그인 — ${result}`);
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
