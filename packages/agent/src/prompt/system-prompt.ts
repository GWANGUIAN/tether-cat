import type { PermissionMode } from '@tethercat/protocol';
import { browsing } from './browsing.js';
import { cards } from './cards.js';
import { connectorGuide, type ConnectorGuideOptions } from './connectors.js';
import { honesty } from './honesty.js';
import { role } from './role.js';
import { tone } from './tone.js';
import { trust } from './trust.js';

/** 새 기능의 안내는 파일을 하나 만들어 이 목록에 더합니다. 매 요청의 사용량이 늘어나므로 짧게 씁니다. */
const sections = [tone, cards, trust, honesty];

export interface SystemPromptOptions {
  /** 에이전트가 자신을 부르는 이름 */
  assistantName: string;
  folder: string;
  mode: PermissionMode;
  canBrowse: boolean;
  connectors: ConnectorGuideOptions;
}

export function createSystemPrompt({
  assistantName,
  folder,
  mode,
  canBrowse,
  connectors,
}: SystemPromptOptions): string {
  return [
    role(assistantName, mode),
    ...sections,
    ...(canBrowse ? [browsing] : []),
    ...connectorGuide(connectors),
    `작업 폴더: ${folder}`,
  ].join('\n\n');
}
