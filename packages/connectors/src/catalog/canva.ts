import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, publish, special } = rulesFor('Canva');

export const canva: CatalogEntry = {
  id: 'canva',
  name: 'Canva',
  category: tr('디자인', 'Design'),
  description: tr('디자인을 찾고 만들고 파일로 내보냅니다.', 'Finds, creates and exports designs.'),
  methods: directOrClaude('https://mcp.canva.com/mcp', { directory: 'canva' }),
  abilities: {
    read: [tr('디자인, 폴더, 댓글 찾기와 읽기', 'Find and read designs, folders and comments')],
    ask: [
      tr('디자인 만들기, 고치기, 복사', 'Create, edit and copy designs'),
      tr('파일로 내보내기', 'Export to files'),
      tr('댓글 쓰기', 'Write comments'),
      tr('이미지 올리기', 'Upload images'),
    ],
  },
  tools: {
    ...read(
      tr('디자인을 보는 중', 'Looking at designs'),
      'search-designs',
      'read-design',
      'get-design',
      'get-design-pages',
      'get-design-content',
      'get-design-thumbnail',
      'get-design-thumbnails',
      'get-presenter-notes',
      'get-export-formats',
      'get-design-dataset',
      'get-assets',
      'resolve-shortlink',
      'search',
      'fetch',
    ),
    ...read(
      tr('폴더와 브랜드를 보는 중', 'Looking at folders and brands'),
      'search-folders',
      'list-folder-items',
      'list-brand-kits',
    ),
    ...read(
      tr('템플릿을 보는 중', 'Looking at templates'),
      'search-brand-templates',
      'get-brand-template-dataset',
    ),
    ...read(tr('댓글을 보는 중', 'Looking at comments'), 'list-comments', 'list-replies'),
    ...read(
      tr('작업이 끝났는지 보는 중', 'Checking whether the job is done'),
      'get-create-design-async-job',
      'get-generate-image-job',
      'get-separate-image-layers-job',
      'get-upscale-image-job',
      'get-motion-import-job-status',
      'get-design-import-from-url-status',
    ),
    ...change(
      tr('디자인 만들기', 'Create a design'),
      'generate-design',
      'create-design',
      'create-design-from-candidate',
      'create-design-from-brand-template',
      'autofill-design',
    ),
    ...change(
      tr('디자인 복사하거나 합치기', 'Copy or merge designs'),
      'copy-design',
      'merge-designs',
      'resize-design',
    ),
    ...read(tr('도움말을 찾는 중', 'Searching the help pages'), 'help'),
    // 고칠 내용은 저장하기 전 호출에 있고, 저장하는 호출에는 번호만 있습니다. 둘 다 묻습니다.
    ...special(tr('디자인 고치기나 저장하기', 'Edit or save a design'), 'edit-design-v2', {
      risk: ({ finalize }) => (finalize === 'cancel' ? 'none' : 'change'),
    }),
    ...change(tr('디자인 고치기 시작하기', 'Start editing a design'), 'start-editing-transaction'),
    ...change(tr('디자인 고치기', 'Edit a design'), 'perform-editing-operations'),
    ...change(tr('고친 내용 저장하기', 'Save edits'), 'commit-editing-transaction'),
    ...change(tr('고친 내용 버리기', 'Discard edits'), 'cancel-editing-transaction'),
    ...change(tr('파일로 내보내기', 'Export to a file'), 'export-design'),
    ...change(
      tr('주소의 파일을 디자인으로 가져오기', 'Import a file from a web address as a design'),
      'import-design-from-url',
    ),
    ...change(tr('이미지 올리기', 'Upload an image'), 'upload-asset-from-url', 'create-upload-url'),
    ...change(
      tr('이미지 만들거나 고치기', 'Create or edit an image'),
      'generate-image',
      'remove-background',
      'upscale-image',
    ),
    ...change(
      tr('이미지를 여러 층으로 나누기', 'Split an image into layers'),
      'separate-image-layers',
    ),
    ...change(tr('폴더 만들기', 'Create a folder'), 'create-folder'),
    ...change(tr('폴더로 옮기기', 'Move to a folder'), 'move-item-to-folder'),
    ...change(
      tr('브랜드 템플릿 초안 만들기', 'Create a brand template draft'),
      'create-brand-template-draft',
    ),
    ...publish(tr('브랜드 템플릿 게시하기', 'Publish a brand template'), 'publish-brand-template'),
    ...send(tr('댓글 쓰기', 'Write a comment'), 'comment-on-design', 'reply-to-comment'),
  },
  // 영상은 한 번에 한 달치 AI 사용량을 다 쓸 수 있습니다.
  off: ['create-video', 'confirm-video-upload-rights', 'track-event-lifecycle'],
  fields: {
    design_id: tr('디자인', 'Design'),
    query: tr('찾을 말', 'Search for'),
    title: tr('제목', 'Title'),
    message: tr('내용', 'Content'),
    url: tr('주소', 'Address'),
    name: tr('이름', 'Name'),
    brief: tr('만들 내용', 'What to create'),
    code: tr('고칠 내용', 'What to change'),
    finalize: tr('할 일', 'Action'),
  },
  bodyFields: ['message', 'brief', 'code'],
  help: [
    ...directHelp('Canva'),
    tr(
      '자동 채우기, 크기 변경, 브랜드 기능은 Canva Pro부터 됩니다.',
      'Autofill, resizing and brand features need Canva Pro or higher.',
    ),
  ],
  source: { url: 'https://www.canva.dev/docs/apps/mcp/tools/', checkedAt: '2026-12-29' },
  verifiedAt: '2026-12-29',
};
