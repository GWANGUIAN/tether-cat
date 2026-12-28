import { attachmentsText } from '../policy/format-value.js';
import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolInput, ToolRule } from './types.js';

const read = (label: string): ToolRule => ({ label, risk: 'none' });
const change = (title: string): ToolRule => ({ label: `Gmail: ${title}`, title, risk: 'change' });
const remove = (title: string): ToolRule => ({ label: `Gmail: ${title}`, title, risk: 'delete' });

/** 라벨을 붙이는 것만으로 메일이 휴지통이나 스팸함으로 갑니다. */
const relabel = (title: string): ToolRule => ({
  ...change(title),
  risk: (input) => (/\b(TRASH|SPAM)\b/i.test(JSON.stringify(input)) ? 'delete' : 'change'),
});

const isFilled = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  !(Array.isArray(value) && value.length === 0);

/** 서버가 `draft_id`처럼 다르게 쓴 이름도 받을 수 있어 같은 것으로 봅니다. */
const has = (input: ToolInput, name: string) =>
  Object.entries(input).some(
    ([key, value]) =>
      key.replaceAll(/[_-]/g, '').toLowerCase() === name.toLowerCase() && isFilled(value),
  );

const noDraft = (input: ToolInput) =>
  has(input, 'draftId')
    ? '임시 저장한 메일의 번호로는 보낼 수 없습니다. 사용자가 내용을 확인할 수 있게 받는 사람, 제목, 본문을 직접 적어 보내세요.'
    : undefined;

const explicitRecipients = (input: ToolInput) => {
  if (!isFilled(input.to)) {
    return '받는 사람이 승인 화면에 보이지 않습니다. `to`에 받는 사람을 모두 적어 다시 부르세요.';
  }
  if (has(input, 'replyAll') && input.replyAll !== false && !isFilled(input.cc)) {
    return '모두에게 답장할 때는 받는 사람이 다 보여야 합니다. `replyAll` 대신 `to`와 `cc`에 모두 적으세요.';
  }
  return undefined;
};

export const gmail: CatalogEntry = {
  id: 'google-gmail',
  name: 'Gmail',
  category: '메일',
  description: '메일을 찾아 읽고, 답장을 쓰고 보냅니다.',
  recommended: true,
  methods: googleMethods('gmail', ['gmail.readonly', 'gmail.compose', 'gmail.modify']),
  abilities: {
    read: ['메일 찾기와 읽기', '첨부 파일 받기', '라벨과 임시 저장한 메일 보기'],
    ask: ['메일 보내기, 답장, 전달', '임시 저장', '라벨 바꾸기', '휴지통과 스팸함으로 옮기기'],
  },
  tools: {
    search_threads: read('Gmail에서 메일을 찾는 중'),
    get_thread: read('Gmail에서 대화를 읽는 중'),
    get_message: read('Gmail에서 메일을 읽는 중'),
    download_gmail_attachment: read('Gmail에서 첨부 파일을 받는 중'),
    list_drafts: read('Gmail에서 임시 저장한 메일을 보는 중'),
    get_draft: read('Gmail에서 임시 저장한 메일을 읽는 중'),
    list_labels: read('Gmail에서 라벨을 보는 중'),
    list_filters: read('Gmail에서 필터를 보는 중'),
    send_message: {
      label: 'Gmail에서 메일을 보내는 중',
      title: '메일 보내기',
      risk: 'send',
      refuse: noDraft,
    },
    reply: {
      label: 'Gmail에서 답장을 보내는 중',
      title: '답장 보내기',
      risk: 'send',
      refuse: (input) => noDraft(input) ?? explicitRecipients(input),
    },
    forward: {
      label: 'Gmail에서 메일을 전달하는 중',
      title: '메일 전달하기 (원래 내용과 첨부 파일 포함)',
      risk: 'send',
      refuse: (input) => noDraft(input) ?? explicitRecipients(input),
    },
    create_draft: change('메일 임시 저장'),
    update_draft: change('임시 저장한 메일 고치기'),
    delete_draft: remove('임시 저장한 메일 지우기'),
    create_label: change('라벨 만들기'),
    update_label: change('라벨 고치기'),
    delete_label: remove('라벨 지우기'),
    create_filter: relabel('메일 필터 만들기'),
    label_message: relabel('메일에 라벨 붙이기'),
    label_thread: relabel('대화에 라벨 붙이기'),
    unlabel_message: change('메일에서 라벨 떼기'),
    unlabel_thread: change('대화에서 라벨 떼기'),
    update_message_labels: relabel('메일의 라벨 바꾸기'),
    apply_sensitive_message_label: remove('메일을 휴지통이나 스팸함으로 옮기기'),
    apply_sensitive_thread_label: remove('대화를 휴지통이나 스팸함으로 옮기기'),
    mark_message_spam: remove('메일을 스팸으로 신고'),
    mark_thread_spam: remove('대화를 스팸으로 신고'),
    unmark_message_spam: change('메일의 스팸 표시 풀기'),
    unmark_thread_spam: change('대화의 스팸 표시 풀기'),
    trash_message: remove('메일을 휴지통으로 옮기기'),
    trash_thread: remove('대화를 휴지통으로 옮기기'),
    untrash_message: change('휴지통에서 메일 되돌리기'),
    untrash_thread: change('휴지통에서 대화 되돌리기'),
  },
  fields: {
    to: '받는 사람',
    cc: '참조',
    bcc: '숨은 참조',
    subject: '제목',
    body: '본문',
    htmlBody: 'HTML 본문',
    forwardText: '덧붙이는 글',
    attachments: { label: '첨부', format: attachmentsText },
    messageId: '메일 번호',
    threadId: '대화 번호',
    draftId: '임시 저장 번호',
    labelIds: '라벨',
  },
  bodyFields: ['body', 'htmlBody', 'forwardText'],
  help: googleHelp('Gmail'),
  source: {
    url: 'https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
