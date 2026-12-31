import { contentSize, formatValue } from '../policy/format-value.js';
import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolRule } from './types.js';
import { t } from '../messages/index.js';

const read = (label: string): ToolRule => ({ label, risk: 'none' });
const change = (title: string): ToolRule => ({ label: `Drive: ${title}`, title, risk: 'change' });

export const googleDrive: CatalogEntry = {
  id: 'google-drive',
  name: 'Google Drive',
  category: t('google-drive.files'),
  description: t('google-drive.finds-and-reads-files'),
  recommended: true,
  methods: googleMethods('drive', ['drive.readonly', 'drive.file']),
  abilities: {
    read: [
      t('google-drive.find-and-read-files'),
      t('google-drive.view-sharing-status-and-version'),
    ],
    ask: [
      t('google-drive.create-copy-and-edit-files'),
      t('google-drive.reply-to-comments'),
      t('google-drive.share-with-other-people'),
      t('google-drive.move-to-trash'),
    ],
  },
  tools: {
    search_files: read(t('google-drive.searching-files-in-drive')),
    list_recent_files: read(t('google-drive.looking-at-recent-files')),
    list_shared_drives: read(t('google-drive.looking-at-shared-drives')),
    list_file_revisions: read(t('google-drive.looking-at-version-history')),
    get_file_metadata: read(t('google-drive.looking-at-file-details')),
    get_file_permissions: read(t('google-drive.looking-at-sharing-status')),
    get_shared_drive_metadata: read(t('google-drive.looking-at-shared-drive-details')),
    read_file_content: read(t('google-drive.reading-file-in-drive')),
    download_file_content: read(t('google-drive.downloading-file-from-drive')),
    create_file: change(t('google-drive.create-file')),
    copy_file: change(t('google-drive.copy-file')),
    update_file: {
      ...change(t('google-drive.change-file-details')),
      // 이름을 바꾸는 도구로 누가 볼 수 있는지도 바꿀 수 있습니다.
      risk: (input) =>
        'inheritedPermissionsDisabled' in input || 'writersCanShare' in input
          ? 'publish'
          : 'change',
    },
    upload_file_revision: change(t('google-drive.upload-new-version-of-file')),
    resolve_comment_thread: change(t('google-drive.resolve-comment')),
    add_comment_reply: {
      label: t('google-drive.replying-to-comment-in-drive'),
      title: t('google-drive.reply-to-comment'),
      risk: 'send',
    },
    request_access: {
      label: t('google-drive.requesting-access-in-drive'),
      title: t('google-drive.ask-files-owner-for-access'),
      risk: 'send',
    },
    share_file: {
      label: t('google-drive.sharing-file-in-drive'),
      title: t('google-drive.share-file'),
      risk: 'publish',
    },
    trash_file: {
      label: t('google-drive.moving-file-to-trash'),
      title: t('google-drive.move-file-to-trash'),
      risk: 'delete',
    },
  },
  fields: {
    title: t('google-drive.name'),
    name: t('google-drive.name'),
    fileId: t('google-drive.file-id'),
    parentId: t('google-drive.destination-folder-id'),
    mimeType: t('google-drive.format'),
    textContent: t('google-drive.content'),
    role: t('google-drive.permission'),
    emailAddress: t('google-drive.share-with'),
    chatSpaceId: t('google-drive.share-with-chat-space'),
    permissionId: {
      label: t('google-drive.audience'),
      format: (value) =>
        value === 'anyoneWithLink' ? t('google-drive.anyone-with-link') : formatValue(value),
    },
    expirationTime: t('google-drive.sharing-ends'),
    emailMessage: t('google-drive.message-to-include'),
    contentMimeType: t('google-drive.format'),
    base64Content: { label: t('google-drive.upload-size'), format: contentSize },
    // 댓글의 글일 수도 있어 크기로 줄이지 않습니다.
    content: t('google-drive.content'),
    description: t('google-drive.description'),
    inheritedPermissionsDisabled: t('google-drive.stop-inheriting-sharing-from-parent'),
    writersCanShare: t('google-drive.editors-can-share'),
  },
  bodyFields: ['textContent'],
  help: googleHelp('Google Drive'),
  source: {
    url: 'https://developers.google.com/workspace/guides/configure-mcp-servers',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
