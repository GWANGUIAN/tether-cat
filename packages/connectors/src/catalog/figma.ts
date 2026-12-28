import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change } = rulesFor('Figma');

export const figma: CatalogEntry = {
  id: 'figma',
  name: 'Figma',
  category: '디자인',
  description: '디자인을 읽고 화면이나 다이어그램을 만듭니다.',
  // Figma의 목록에 있는 클라이언트만 직접 로그인할 수 있습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.figma.com/mcp' }],
  abilities: {
    read: ['디자인, 변수, 댓글 읽기', '화면 캡처 보기', '디자인 시스템 찾기'],
    ask: ['파일 만들기와 고치기', '다이어그램 만들기', '이미지 올리기'],
  },
  tools: {
    ...read(
      '디자인을 읽는 중',
      'get_design_context',
      'get_metadata',
      'get_screenshot',
      'get_variable_defs',
      'get_motion_context',
      'get_figjam',
      'get_comments',
      'download_assets',
    ),
    ...read(
      '디자인 시스템을 찾는 중',
      'search_design_system',
      'get_libraries',
      'get_code_connect_map',
      'get_code_connect_suggestions',
      'get_context_for_code_connect',
      'create_design_system_rules',
    ),
    ...read('계정을 보는 중', 'whoami'),
    ...change('새 파일 만들기', 'create_new_file'),
    ...change('파일 고치기', 'use_figma'),
    ...change('다이어그램 만들기', 'generate_diagram'),
    ...change('화면을 디자인으로 가져오기', 'generate_figma_design', 'html_to_figma'),
    ...change('코드를 Figma로 보내기 (AI 크레딧을 쓸 수 있음)', 'send_code_to_figma'),
    ...change('이미지 올리기', 'upload_assets'),
    ...change(
      '이미지 만들어 넣기 (AI 크레딧 사용)',
      'generate_image',
      'generate_vector_illustration',
    ),
    ...change('브랜치 만들기', 'create_branch'),
    ...change('버전 저장하기', 'save_file_version'),
    ...change('댓글 해결 표시 바꾸기', 'set_comment_resolved_state'),
    ...change('코드와 컴포넌트 연결하기', 'add_code_connect_map', 'send_code_connect_mappings'),
  },
  // Weave 크레딧을 씁니다.
  off: [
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
  fields: { fileKey: '파일', nodeId: '위치', name: '이름', code: '실행할 코드' },
  bodyFields: ['code'],
  help: claudeHelp('Figma'),
  source: {
    url: 'https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/',
    checkedAt: '2026-12-29',
  },
};
