import { tr } from '@tethercat/protocol';
import { contentSize, formatValue } from '../policy/format-value.js';
import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolRule } from './types.js';

const read = (label: string): ToolRule => ({ label, risk: 'none' });
const change = (title: string): ToolRule => ({ label: `Drive: ${title}`, title, risk: 'change' });

export const googleDrive: CatalogEntry = {
  id: 'google-drive',
  name: 'Google Drive',
  category: tr('파일', 'Files'),
  description: tr(
    '드라이브의 파일을 찾아 읽고, 새 파일을 올립니다.',
    'Finds and reads files in Drive, and uploads new ones.',
  ),
  recommended: true,
  methods: googleMethods('drive', ['drive.readonly', 'drive.file']),
  abilities: {
    read: [
      tr('파일 찾기와 읽기', 'Find and read files'),
      tr('공유 상태와 수정 기록 보기', 'View sharing status and version history'),
    ],
    ask: [
      tr('파일 만들기, 복사, 고치기', 'Create, copy and edit files'),
      tr('댓글에 답하기', 'Reply to comments'),
      tr('다른 사람과 공유하기', 'Share with other people'),
      tr('휴지통으로 옮기기', 'Move to Trash'),
    ],
  },
  tools: {
    search_files: read(tr('Drive에서 파일을 찾는 중', 'Searching files in Drive')),
    list_recent_files: read(
      tr('Drive에서 최근 파일을 보는 중', 'Looking at recent files in Drive'),
    ),
    list_shared_drives: read(
      tr('Drive에서 공유 드라이브를 보는 중', 'Looking at shared drives in Drive'),
    ),
    list_file_revisions: read(
      tr('Drive에서 수정 기록을 보는 중', 'Looking at version history in Drive'),
    ),
    get_file_metadata: read(
      tr('Drive에서 파일 정보를 보는 중', 'Looking at file details in Drive'),
    ),
    get_file_permissions: read(
      tr('Drive에서 공유 상태를 보는 중', 'Looking at sharing status in Drive'),
    ),
    get_shared_drive_metadata: read(
      tr('Drive에서 공유 드라이브 정보를 보는 중', 'Looking at shared drive details in Drive'),
    ),
    read_file_content: read(tr('Drive에서 파일을 읽는 중', 'Reading a file in Drive')),
    download_file_content: read(tr('Drive에서 파일을 받는 중', 'Downloading a file from Drive')),
    create_file: change(tr('파일 만들기', 'Create a file')),
    copy_file: change(tr('파일 복사하기', 'Copy a file')),
    update_file: {
      ...change(tr('파일 정보 바꾸기', 'Change file details')),
      // 이름을 바꾸는 도구로 누가 볼 수 있는지도 바꿀 수 있습니다.
      risk: (input) =>
        'inheritedPermissionsDisabled' in input || 'writersCanShare' in input
          ? 'publish'
          : 'change',
    },
    upload_file_revision: change(tr('파일의 새 버전 올리기', 'Upload a new version of a file')),
    resolve_comment_thread: change(tr('댓글을 해결됨으로 바꾸기', 'Resolve a comment')),
    add_comment_reply: {
      label: tr('Drive에서 댓글에 답하는 중', 'Replying to a comment in Drive'),
      title: tr('댓글에 답하기', 'Reply to a comment'),
      risk: 'send',
    },
    request_access: {
      label: tr('Drive에서 접근 권한을 요청하는 중', 'Requesting access in Drive'),
      title: tr('파일 주인에게 접근 권한 요청하기', 'Ask the file’s owner for access'),
      risk: 'send',
    },
    share_file: {
      label: tr('Drive에서 파일을 공유하는 중', 'Sharing a file in Drive'),
      title: tr('파일 공유하기', 'Share a file'),
      risk: 'publish',
    },
    trash_file: {
      label: tr('Drive에서 파일을 휴지통으로 옮기는 중', 'Moving a file to Trash in Drive'),
      title: tr('파일을 휴지통으로 옮기기', 'Move a file to Trash'),
      risk: 'delete',
    },
  },
  fields: {
    title: tr('이름', 'Name'),
    name: tr('이름', 'Name'),
    fileId: tr('파일 번호', 'File ID'),
    parentId: tr('넣을 폴더 번호', 'Destination folder ID'),
    mimeType: tr('형식', 'Format'),
    textContent: tr('내용', 'Content'),
    role: tr('권한', 'Permission'),
    emailAddress: tr('공유할 사람', 'Share with'),
    chatSpaceId: tr('공유할 채팅방', 'Share with chat space'),
    permissionId: {
      label: tr('공유 대상', 'Audience'),
      format: (value) =>
        value === 'anyoneWithLink'
          ? tr('링크가 있는 모든 사람', 'Anyone with the link')
          : formatValue(value),
    },
    expirationTime: tr('공유가 끝나는 때', 'Sharing ends'),
    emailMessage: tr('함께 보낼 글', 'Message to include'),
    contentMimeType: tr('형식', 'Format'),
    base64Content: { label: tr('올릴 파일의 크기', 'Upload size'), format: contentSize },
    // 댓글의 글일 수도 있어 크기로 줄이지 않습니다.
    content: tr('내용', 'Content'),
    description: tr('설명', 'Description'),
    inheritedPermissionsDisabled: tr(
      '상위 폴더의 공유 권한 끊기',
      'Stop inheriting sharing from the parent folder',
    ),
    writersCanShare: tr('편집자가 공유할 수 있음', 'Editors can share'),
  },
  bodyFields: ['textContent'],
  help: googleHelp('Google Drive'),
  source: {
    url: 'https://developers.google.com/workspace/guides/configure-mcp-servers',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
