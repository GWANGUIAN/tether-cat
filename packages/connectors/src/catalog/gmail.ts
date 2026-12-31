import { attachmentsText } from '../policy/format-value.js';
import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolInput, ToolRule } from './types.js';
import { t } from '../messages/index.js';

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
  category: t('gmail.email'),
  description: t('gmail.finds-reads-answers-and-sends'),
  recommended: true,
  methods: googleMethods('gmail', ['gmail.readonly', 'gmail.compose', 'gmail.modify']),
  abilities: {
    read: [
      t('gmail.find-and-read-email'),
      t('gmail.download-attachments'),
      t('gmail.view-labels-and-drafts'),
    ],
    ask: [
      t('gmail.send-reply-to-and-forward'),
      t('gmail.save-drafts'),
      t('gmail.change-labels'),
      t('gmail.move-to-trash-or-spam'),
    ],
  },
  tools: {
    search_threads: read(t('gmail.searching-email-in-gmail')),
    get_thread: read(t('gmail.reading-conversation-in-gmail')),
    get_message: read(t('gmail.reading-email-in-gmail')),
    download_gmail_attachment: read(t('gmail.downloading-attachment-from-gmail')),
    list_drafts: read(t('gmail.looking-at-drafts-in-gmail')),
    get_draft: read(t('gmail.reading-draft-in-gmail')),
    list_labels: read(t('gmail.looking-at-labels-in-gmail')),
    list_filters: read(t('gmail.looking-at-filters-in-gmail')),
    send_message: {
      label: t('gmail.sending-email-in-gmail'),
      title: t('gmail.send-email'),
      risk: 'send',
      refuse: noDraft,
    },
    reply: {
      label: t('gmail.sending-reply-in-gmail'),
      title: t('gmail.send-reply'),
      risk: 'send',
      refuse: (input) => noDraft(input) ?? explicitRecipients(input),
    },
    forward: {
      label: t('gmail.forwarding-email-in-gmail'),
      title: t('gmail.forward-email-with-original-text'),
      risk: 'send',
      refuse: (input) => noDraft(input) ?? explicitRecipients(input),
    },
    create_draft: change(t('gmail.save-draft')),
    update_draft: change(t('gmail.edit-draft')),
    delete_draft: remove(t('gmail.delete-draft')),
    create_label: change(t('gmail.create-label')),
    update_label: change(t('gmail.edit-label')),
    delete_label: remove(t('gmail.delete-label')),
    create_filter: relabel(t('gmail.create-email-filter')),
    label_message: relabel(t('gmail.label-email')),
    label_thread: relabel(t('gmail.label-conversation')),
    unlabel_message: change(t('gmail.remove-label-from-email')),
    unlabel_thread: change(t('gmail.remove-label-from-conversation')),
    update_message_labels: relabel(t('gmail.change-emails-labels')),
    apply_sensitive_message_label: remove(t('gmail.move-email-to-trash-or-spam')),
    apply_sensitive_thread_label: remove(t('gmail.move-conversation-to-trash-or-spam')),
    mark_message_spam: remove(t('gmail.report-email-as-spam')),
    mark_thread_spam: remove(t('gmail.report-conversation-as-spam')),
    unmark_message_spam: change(t('gmail.mark-email-as-not-spam')),
    unmark_thread_spam: change(t('gmail.mark-conversation-as-not-spam')),
    trash_message: remove(t('gmail.move-email-to-trash')),
    trash_thread: remove(t('gmail.move-conversation-to-trash')),
    untrash_message: change(t('gmail.restore-email-from-trash')),
    untrash_thread: change(t('gmail.restore-conversation-from-trash')),
  },
  fields: {
    to: t('gmail.to'),
    cc: t('gmail.cc'),
    bcc: t('gmail.bcc'),
    subject: t('gmail.subject'),
    body: t('gmail.body'),
    htmlBody: t('gmail.html-body'),
    forwardText: t('gmail.added-text'),
    attachments: { label: t('gmail.attachments'), format: attachmentsText },
    messageId: t('gmail.email-id'),
    threadId: t('gmail.conversation-id'),
    draftId: t('gmail.draft-id'),
    labelIds: t('gmail.labels'),
  },
  bodyFields: ['body', 'htmlBody', 'forwardText'],
  help: googleHelp('Gmail'),
  source: {
    url: 'https://developers.google.com/workspace/gmail/api/guides/configure-mcp-server',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
