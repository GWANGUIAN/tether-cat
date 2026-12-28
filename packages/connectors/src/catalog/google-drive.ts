import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolRule } from './types.js';

const read = (label: string): ToolRule => ({ label, risk: 'none' });
const change = (title: string): ToolRule => ({ label: `Drive: ${title}`, title, risk: 'change' });

export const googleDrive: CatalogEntry = {
  id: 'google-drive',
  name: 'Google Drive',
  category: '파일',
  description: '드라이브의 파일을 찾아 읽고, 새 파일을 올립니다.',
  recommended: true,
  methods: googleMethods('drive', ['drive.readonly', 'drive.file']),
  abilities: {
    read: ['파일 찾기와 읽기', '공유 상태와 수정 기록 보기'],
    ask: [
      '파일 만들기, 복사, 고치기',
      '댓글에 답하기',
      '다른 사람과 공유하기',
      '휴지통으로 옮기기',
    ],
  },
  tools: {
    search_files: read('Drive에서 파일을 찾는 중'),
    list_recent_files: read('Drive에서 최근 파일을 보는 중'),
    list_shared_drives: read('Drive에서 공유 드라이브를 보는 중'),
    list_file_revisions: read('Drive에서 수정 기록을 보는 중'),
    get_file_metadata: read('Drive에서 파일 정보를 보는 중'),
    get_file_permissions: read('Drive에서 공유 상태를 보는 중'),
    get_shared_drive_metadata: read('Drive에서 공유 드라이브 정보를 보는 중'),
    read_file_content: read('Drive에서 파일을 읽는 중'),
    download_file_content: read('Drive에서 파일을 받는 중'),
    create_file: change('파일 만들기'),
    copy_file: change('파일 복사하기'),
    update_file: change('파일 고치기'),
    upload_file_revision: change('파일의 새 버전 올리기'),
    resolve_comment_thread: change('댓글을 해결됨으로 바꾸기'),
    add_comment_reply: {
      label: 'Drive에서 댓글에 답하는 중',
      title: '댓글에 답하기',
      risk: 'send',
    },
    request_access: {
      label: 'Drive에서 접근 권한을 요청하는 중',
      title: '파일 주인에게 접근 권한 요청하기',
      risk: 'send',
    },
    share_file: { label: 'Drive에서 파일을 공유하는 중', title: '파일 공유하기', risk: 'publish' },
    trash_file: {
      label: 'Drive에서 파일을 휴지통으로 옮기는 중',
      title: '파일을 휴지통으로 옮기기',
      risk: 'delete',
    },
  },
  fields: {
    title: '이름',
    name: '이름',
    fileId: '파일 번호',
    parentId: '넣을 폴더 번호',
    mimeType: '형식',
    textContent: '내용',
    role: '권한',
    emailAddress: '공유할 사람',
  },
  bodyFields: ['textContent'],
  help: googleHelp('Google Drive'),
  source: {
    url: 'https://developers.google.com/workspace/guides/configure-mcp-servers',
    checkedAt: GOOGLE_CHECKED_AT,
  },
};
