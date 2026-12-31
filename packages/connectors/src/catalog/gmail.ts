import { tr } from '@tethercat/protocol';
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
  category: tr('메일', 'Email'),
  description: tr(
    '메일을 찾아 읽고, 답장을 쓰고 보냅니다.',
    'Finds, reads, answers and sends email.',
  ),
  recommended: true,
  methods: googleMethods('gmail', ['gmail.readonly', 'gmail.compose', 'gmail.modify']),
  abilities: {
    read: [
      tr('메일 찾기와 읽기', 'Find and read email'),
      tr('첨부 파일 받기', 'Download attachments'),
      tr('라벨과 임시 저장한 메일 보기', 'View labels and drafts'),
    ],
    ask: [
      tr('메일 보내기, 답장, 전달', 'Send, reply to and forward email'),
      tr('임시 저장', 'Save drafts'),
      tr('라벨 바꾸기', 'Change labels'),
      tr('휴지통과 스팸함으로 옮기기', 'Move to Trash or Spam'),
    ],
  },
  tools: {
    search_threads: read(tr('Gmail에서 메일을 찾는 중', 'Searching email in Gmail')),
    get_thread: read(tr('Gmail에서 대화를 읽는 중', 'Reading a conversation in Gmail')),
    get_message: read(tr('Gmail에서 메일을 읽는 중', 'Reading an email in Gmail')),
    download_gmail_attachment: read(
      tr('Gmail에서 첨부 파일을 받는 중', 'Downloading an attachment from Gmail'),
    ),
    list_drafts: read(tr('Gmail에서 임시 저장한 메일을 보는 중', 'Looking at drafts in Gmail')),
    get_draft: read(tr('Gmail에서 임시 저장한 메일을 읽는 중', 'Reading a draft in Gmail')),
    list_labels: read(tr('Gmail에서 라벨을 보는 중', 'Looking at labels in Gmail')),
    list_filters: read(tr('Gmail에서 필터를 보는 중', 'Looking at filters in Gmail')),
    send_message: {
      label: tr('Gmail에서 메일을 보내는 중', 'Sending an email in Gmail'),
      title: tr('메일 보내기', 'Send an email'),
      risk: 'send',
      refuse: noDraft,
    },
    reply: {
      label: tr('Gmail에서 답장을 보내는 중', 'Sending a reply in Gmail'),
      title: tr('답장 보내기', 'Send a reply'),
      risk: 'send',
      refuse: (input) => noDraft(input) ?? explicitRecipients(input),
    },
    forward: {
      label: tr('Gmail에서 메일을 전달하는 중', 'Forwarding an email in Gmail'),
      title: tr(
        '메일 전달하기 (원래 내용과 첨부 파일 포함)',
        'Forward an email (with the original text and attachments)',
      ),
      risk: 'send',
      refuse: (input) => noDraft(input) ?? explicitRecipients(input),
    },
    create_draft: change(tr('메일 임시 저장', 'Save a draft')),
    update_draft: change(tr('임시 저장한 메일 고치기', 'Edit a draft')),
    delete_draft: remove(tr('임시 저장한 메일 지우기', 'Delete a draft')),
    create_label: change(tr('라벨 만들기', 'Create a label')),
    update_label: change(tr('라벨 고치기', 'Edit a label')),
    delete_label: remove(tr('라벨 지우기', 'Delete a label')),
    create_filter: relabel(tr('메일 필터 만들기', 'Create an email filter')),
    label_message: relabel(tr('메일에 라벨 붙이기', 'Label an email')),
    label_thread: relabel(tr('대화에 라벨 붙이기', 'Label a conversation')),
    unlabel_message: change(tr('메일에서 라벨 떼기', 'Remove a label from an email')),
    unlabel_thread: change(tr('대화에서 라벨 떼기', 'Remove a label from a conversation')),
    update_message_labels: relabel(tr('메일의 라벨 바꾸기', 'Change an email’s labels')),
    apply_sensitive_message_label: remove(
      tr('메일을 휴지통이나 스팸함으로 옮기기', 'Move an email to Trash or Spam'),
    ),
    apply_sensitive_thread_label: remove(
      tr('대화를 휴지통이나 스팸함으로 옮기기', 'Move a conversation to Trash or Spam'),
    ),
    mark_message_spam: remove(tr('메일을 스팸으로 신고', 'Report an email as spam')),
    mark_thread_spam: remove(tr('대화를 스팸으로 신고', 'Report a conversation as spam')),
    unmark_message_spam: change(tr('메일의 스팸 표시 풀기', 'Mark an email as not spam')),
    unmark_thread_spam: change(tr('대화의 스팸 표시 풀기', 'Mark a conversation as not spam')),
    trash_message: remove(tr('메일을 휴지통으로 옮기기', 'Move an email to Trash')),
    trash_thread: remove(tr('대화를 휴지통으로 옮기기', 'Move a conversation to Trash')),
    untrash_message: change(tr('휴지통에서 메일 되돌리기', 'Restore an email from Trash')),
    untrash_thread: change(tr('휴지통에서 대화 되돌리기', 'Restore a conversation from Trash')),
  },
  fields: {
    to: tr('받는 사람', 'To'),
    cc: tr('참조', 'Cc'),
    bcc: tr('숨은 참조', 'Bcc'),
    subject: tr('제목', 'Subject'),
    body: tr('본문', 'Body'),
    htmlBody: tr('HTML 본문', 'HTML body'),
    forwardText: tr('덧붙이는 글', 'Added text'),
    attachments: { label: tr('첨부', 'Attachments'), format: attachmentsText },
    messageId: tr('메일 번호', 'Email ID'),
    threadId: tr('대화 번호', 'Conversation ID'),
    draftId: tr('임시 저장 번호', 'Draft ID'),
    labelIds: tr('라벨', 'Labels'),
  },
  bodyFields: ['body', 'htmlBody', 'forwardText'],
  help: googleHelp('Gmail'),
  source: {
    url: 'https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
