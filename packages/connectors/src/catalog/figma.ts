import { tr } from '@tethercat/protocol';
import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change } = rulesFor('Figma');

export const figma: CatalogEntry = {
  id: 'figma',
  name: 'Figma',
  category: tr('디자인', 'Design'),
  description: tr(
    '디자인을 읽고 화면이나 다이어그램을 만듭니다.',
    'Reads designs and creates screens and diagrams.',
  ),
  // Figma의 목록에 있는 클라이언트만 직접 로그인할 수 있습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.figma.com/mcp', directory: 'figma' }],
  abilities: {
    read: [
      tr('디자인, 변수, 댓글 읽기', 'Read designs, variables and comments'),
      tr('화면 캡처 보기', 'View screenshots'),
      tr('디자인 시스템 찾기', 'Search design systems'),
    ],
    ask: [
      tr('파일 만들기와 고치기', 'Create and edit files'),
      tr('다이어그램 만들기', 'Create diagrams'),
      tr('이미지 올리기', 'Upload images'),
    ],
  },
  tools: {
    ...read(
      tr('디자인을 읽는 중', 'Reading a design'),
      'get_design_context',
      'get_metadata',
      'get_screenshot',
      'get_variable_defs',
      'get_motion_context',
      'get_figjam',
      'get_comments',
      'get_interaction_context',
      'download_assets',
    ),
    ...read(
      tr('디자인 시스템을 찾는 중', 'Searching the design system'),
      'search_design_system',
      'get_libraries',
      'get_code_connect_map',
      'get_code_connect_suggestions',
      'get_context_for_code_connect',
      'create_design_system_rules',
      'list_library_guidelines',
      'get_library_guidelines',
      'get_figma_skill',
    ),
    ...read(
      tr('플러그인과 셰이더를 보는 중', 'Looking at plugins and shaders'),
      'list_generative_plugins',
      'get_generative_plugin',
      'list_shaders',
      'list_file_shaders',
      'get_shader',
    ),
    ...read(tr('계정을 보는 중', 'Looking at the account'), 'whoami'),
    ...change(tr('영상으로 내보내기', 'Export as video'), 'export_video'),
    ...change(tr('라이브러리 안내 고치기', 'Edit library guidance'), 'update_library_guidelines'),
    ...change(
      tr('플러그인 만들기나 고치기', 'Create or edit a plugin'),
      'create_generative_plugin',
      'update_generative_plugin',
    ),
    ...change(
      tr('셰이더 만들기나 고치기', 'Create or edit a shader'),
      'create_shader',
      'update_shader',
    ),
    ...change(tr('새 파일 만들기', 'Create a file'), 'create_new_file'),
    ...change(tr('파일 고치기', 'Edit a file'), 'use_figma'),
    ...change(tr('다이어그램 만들기', 'Create a diagram'), 'generate_diagram'),
    ...change(
      tr('화면을 디자인으로 가져오기', 'Import a screen as a design'),
      'generate_figma_design',
      'html_to_figma',
    ),
    ...change(
      tr(
        '코드를 Figma로 보내기 (AI 크레딧을 쓸 수 있음)',
        'Send code to Figma (may use AI credits)',
      ),
      'send_code_to_figma',
    ),
    ...change(tr('이미지 올리기', 'Upload an image'), 'upload_assets'),
    ...change(
      tr('이미지 만들어 넣기 (AI 크레딧 사용)', 'Generate and insert an image (uses AI credits)'),
      'generate_image',
      'generate_vector_illustration',
    ),
    ...change(tr('브랜치 만들기', 'Create a branch'), 'create_branch'),
    ...change(tr('버전 저장하기', 'Save a version'), 'save_file_version'),
    ...change(
      tr('댓글 해결 표시 바꾸기', 'Change a comment’s resolved status'),
      'set_comment_resolved_state',
    ),
    ...change(
      tr('코드와 컴포넌트 연결하기', 'Link code to components'),
      'add_code_connect_map',
      'send_code_connect_mappings',
    ),
  },
  off: [
    // 하는 일의 설명을 Figma에 남깁니다. 없어도 다른 도구를 쓸 수 있습니다.
    'create_session',
    'send_feedback',
    // 다음 작업의 지시를 바꿉니다.
    'create_custom_skill',
    'edit_custom_skill',
    // Weave 크레딧을 씁니다.
    'weave_build_workflow',
    'weave_get_workflow',
    'weave_search_workspace',
    'weave_get_node_catalog',
    'weave_request_report',
    'weave_run_tool',
    'weave_run_model',
    'weave_cancel_tool_run',
    'weave_upload_asset',
    'weave_list_tools',
    'weave_get_tool_inputs',
    'weave_get_tool_run_output',
    'weave_find_model',
    'weave_get_model_run_output',
  ],
  fields: {
    fileKey: tr('파일', 'File'),
    fileName: tr('파일 이름', 'File name'),
    editorType: tr('종류', 'Type'),
    nodeId: tr('위치', 'Location'),
    name: tr('이름', 'Name'),
    code: tr('실행할 코드', 'Code to run'),
  },
  bodyFields: ['code'],
  help: claudeHelp('Figma'),
  source: {
    url: 'https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/',
    checkedAt: '2026-12-29',
  },
  verifiedAt: '2026-12-29',
};
