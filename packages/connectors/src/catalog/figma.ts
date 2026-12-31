import { claudeHelp, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read, change } = rulesFor('Figma');

export const figma: CatalogEntry = {
  id: 'figma',
  name: 'Figma',
  category: t('figma.design'),
  description: t('figma.reads-designs-and-creates-screens'),
  // Figma의 목록에 있는 클라이언트만 직접 로그인할 수 있습니다.
  methods: [{ kind: 'claude-ai', url: 'https://mcp.figma.com/mcp', directory: 'figma' }],
  abilities: {
    read: [
      t('figma.read-designs-variables-and-comments'),
      t('figma.view-screenshots'),
      t('figma.search-design-systems'),
    ],
    ask: [t('figma.create-and-edit-files'), t('figma.create-diagrams'), t('figma.upload-images')],
  },
  tools: {
    ...read(
      t('figma.reading-design'),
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
      t('figma.searching-design-system'),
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
      t('figma.looking-at-plugins-and-shaders'),
      'list_generative_plugins',
      'get_generative_plugin',
      'list_shaders',
      'list_file_shaders',
      'get_shader',
    ),
    ...read(t('figma.looking-at-account'), 'whoami'),
    ...change(t('figma.export-as-video'), 'export_video'),
    ...change(t('figma.edit-library-guidance'), 'update_library_guidelines'),
    ...change(
      t('figma.create-or-edit-plugin'),
      'create_generative_plugin',
      'update_generative_plugin',
    ),
    ...change(t('figma.create-or-edit-shader'), 'create_shader', 'update_shader'),
    ...change(t('figma.create-file'), 'create_new_file'),
    ...change(t('figma.edit-file'), 'use_figma'),
    ...change(t('figma.create-diagram'), 'generate_diagram'),
    ...change(t('figma.import-screen-as-design'), 'generate_figma_design', 'html_to_figma'),
    ...change(t('figma.send-code-to-figma-may'), 'send_code_to_figma'),
    ...change(t('figma.upload-image'), 'upload_assets'),
    ...change(
      t('figma.generate-and-insert-image-uses'),
      'generate_image',
      'generate_vector_illustration',
    ),
    ...change(t('figma.create-branch'), 'create_branch'),
    ...change(t('figma.save-version'), 'save_file_version'),
    ...change(t('figma.change-comments-resolved-status'), 'set_comment_resolved_state'),
    ...change(
      t('figma.link-code-to-components'),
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
    fileKey: t('figma.file'),
    fileName: t('figma.file-name'),
    editorType: t('figma.type'),
    nodeId: t('figma.location'),
    name: t('figma.name'),
    code: t('figma.code-to-run'),
  },
  bodyFields: ['code'],
  help: claudeHelp('Figma'),
  source: {
    url: 'https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/',
    checkedAt: '2026-12-29',
  },
  verifiedAt: '2026-12-29',
};
