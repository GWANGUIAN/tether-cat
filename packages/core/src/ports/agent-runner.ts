import type {
  AppError,
  ApprovalPreview,
  MyInfoItem,
  PermissionMode,
  PlanItem,
  Question,
  QuestionAnswers,
  StepKind,
} from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';
import type { AllowedBy, GrantTarget, ToolAction } from '../approvals/decide-approval.js';
import type { ConnectorSession } from './connectors.js';
import type { RunChanges } from '../changes/change-store.js';

/**
 * 에이전트로 작업을 실행합니다. 실제 구현은 `packages/agent`, 테스트 구현은 `core/testing`에 있으며
 * 둘 다 `describeAgentRunner` 규격을 통과해야 합니다.
 */
export interface AgentRunner {
  /** 바로 돌려줍니다. 이벤트는 이 함수가 끝난 뒤에 보냅니다. */
  start(request: AgentRunRequest): AgentRun;
  /** 에이전트가 제목을 정하지 않았을 때 작은 모델로 만듭니다. 만들지 못하면 `undefined`입니다. */
  createTitle(text: string): Promise<string | undefined>;
  /**
   * `checkpoint`의 답변까지 기억하는 새 대화를 만듭니다. 원래 대화는 그대로입니다. 그 답변이 기록에
   * 남아 있지 않으면 `undefined`입니다.
   */
  fork(options: AgentForkOptions): Promise<AgentFork | undefined>;
  /** 에이전트가 보관한 대화 기록을 지웁니다. 이미 없으면 아무 일도 하지 않습니다. */
  deleteSession(sessionId: string): Promise<void>;
}

export interface AgentForkOptions {
  sessionId: string;
  /** 대화를 하던 작업 폴더입니다. 새 대화도 이 폴더에서 이어 가야 합니다. */
  folder: string;
  /** `message` 이벤트에 있던 값입니다. */
  checkpoint: string;
}

export interface AgentFork {
  sessionId: string;
  /** 원래 대화의 `checkpoint`와 새 대화에서의 값입니다. 이어지지 않는 것은 없습니다. */
  checkpoints: ReadonlyMap<string, string>;
}

export interface AgentInput {
  id: string;
  /** 사진만 보냈으면 비어 있을 수 있습니다. */
  text: string;
  images?: readonly AgentImage[];
  /** 작업 폴더에 저장한 첨부 파일의 위치입니다. */
  files?: readonly string[];
}

export interface AgentImage {
  mime: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
  data: Uint8Array;
}

export interface AgentRunRequest {
  /** 순서대로 한 번에 전달합니다. 하나 이상이어야 합니다. */
  inputs: readonly AgentInput[];
  /** 작업 폴더의 실제 경로입니다. 이 폴더 밖의 파일은 읽거나 바꿀 수 없습니다. */
  folder: string;
  /** 있으면 이전 대화를 이어 갑니다. */
  sessionId?: string;
  model?: string;
  tools: readonly AgentTool[];
  /** 에이전트가 쓸 수 있는 내 정보의 항목입니다. 안내에만 쓰며 값은 넘기지 않습니다. */
  myInfoItems?: readonly MyInfoItem[];
  /** 시작할 때의 권한입니다. 안내와 도구 목록에만 쓰고, 실행해도 되는지는 `authorize`에 묻습니다. */
  permissionMode: PermissionMode;
  /** 제목이 필요하면 `title` 이벤트를 보냅니다. */
  needsTitle: boolean;
  /** `schedule`이면 사용자가 보고 있지 않을 때 저절로 시작했습니다. 안내에만 씁니다. */
  trigger: 'user' | 'schedule';
  onEvent: (event: AgentEvent) => void;
  /**
   * 도구를 부를 때마다 실행하기 직전에 부릅니다. 읽기도 예외가 아닙니다. `allowed`가 아니면 실행하지
   * 않으며, 허용은 물어본 그 입력으로 한 번 실행하는 데만 씁니다.
   */
  authorize: (request: ToolRequest) => Promise<Authorization>;
  /** 실행기가 직접 연결할 연동과, 켰지만 쓸 수 없는 연동입니다. 나머지 연동의 도구는 `tools`에 있습니다. */
  connectors?: Pick<ConnectorSession, 'hosted' | 'unavailable'>;
  /** 편집 도구로 바꾸는 파일의 앞뒤를 알려 되돌릴 수 있게 합니다. */
  changes: RunChanges;
  /** 에이전트가 사용자에게 물을 때 부릅니다. 답을 받으면 같은 실행을 이어 갑니다. */
  askQuestions: (request: QuestionRequest) => Promise<QuestionOutcome>;
}

export interface ToolRequest extends ToolAction {
  /** 무엇을 하는지입니다. 예: "notes.md 고치기" */
  title: string;
  /** 승인을 받아야 할 때만 부릅니다. */
  preview: () => ApprovalPreview | Promise<ApprovalPreview>;
  /** PC 밖으로 나갈 수 있는 입력입니다. 등록한 내 정보가 들어 있으면 승인받습니다. */
  outgoing?: string;
  /** 내 정보를 입력할 사이트입니다. 사용자가 다음부터 묻지 않게 고를 수 있습니다. */
  site?: string;
  /** 이번 작업 동안 같은 일을 묶어 허용할 대상입니다. 없으면 묶어 허용할 수 없습니다. */
  grantTarget?: GrantTarget;
  /** 도구가 끊기면 울립니다. 기다리던 승인은 `cancelled`로 닫힙니다. */
  signal: AbortSignal;
}

export type Authorization =
  | { outcome: 'allowed'; by: AllowedBy }
  /** `note`는 사용자가 거절하며 남긴 지시입니다. */
  | { outcome: 'denied'; note?: string }
  | { outcome: 'cancelled' | 'expired' }
  /** 묻지 않고 거부했습니다. */
  | { outcome: 'outside_folder' | 'read_only' };

export interface QuestionRequest {
  questions: Question[];
  /** 질문이 끊기면 울립니다. */
  signal: AbortSignal;
}
/** `cancelled`는 작업을 멈췄거나, 카드에 답하는 대신 메시지를 보낸 것입니다. */
export type QuestionOutcome =
  { outcome: 'answered'; answers: QuestionAnswers } | { outcome: 'cancelled' | 'expired' };

export interface AgentRun {
  /** `false`면 마무리 중이라 더 받지 않습니다. `finished`를 기다린 뒤 새로 시작합니다. */
  readonly accepting: boolean;
  /**
   * 작업 중에 지시를 더합니다. `next`는 하던 도구가 끝난 뒤, `now`는 하던 도구를 끊고 반영합니다.
   * `accepting`이 `false`면 부르지 않습니다.
   */
  send(input: AgentInput, delivery: 'next' | 'now'): void;
  /** 멈춰 달라고 합니다. 아직 반영되지 않은 지시도 실행하지 않습니다. 여러 번 불러도 됩니다. */
  interrupt(): void;
  /** 응답하지 않는 작업을 강제로 끝냅니다. `finished`가 곧 끝나야 합니다. */
  kill(): void;
  /** 이벤트를 모두 보낸 뒤에 끝납니다. 예상한 실패는 던지지 않고 결과로 알립니다. */
  readonly finished: Promise<AgentRunResult>;
}

export type AgentRunResult =
  | { status: 'done' | 'interrupted' }
  | {
      status: 'failed';
      error: AppError;
      /** 이전 대화를 찾지 못했습니다. 다음에는 새 대화로 시작해야 합니다. */
      sessionLost?: boolean;
    };

export type AgentEvent =
  /** 다음에 대화를 이어 갈 때 쓸 값입니다. */
  | { type: 'session'; sessionId: string }
  /** 이 지시를 에이전트가 읽었습니다. */
  | { type: 'input.received'; inputId: string }
  /** 새 답변을 쓰기 시작했습니다. 이전 답변이 도중에 끊겼어도 이어 붙이지 않게 합니다. */
  | { type: 'text.started' }
  /** 완성되기 전의 글 조각입니다. */
  | { type: 'text.delta'; text: string }
  /** 완성된 답변입니다. `checkpoint`가 있으면 여기서부터 대화를 나눌 수 있습니다. */
  | { type: 'message'; markdown: string; checkpoint?: string }
  | { type: 'step.started'; stepId: string; parentId?: string; kind: StepKind; label: string }
  | { type: 'step.finished'; stepId: string; status: 'done' | 'failed'; detail?: string }
  | { type: 'plan'; items: PlanItem[] }
  | { type: 'title'; title: string }
  /** 에이전트가 기억할 수 있는 양 중에서 이 대화가 쓰는 비율(0~100)입니다. 알 수 없으면 보내지 않습니다. */
  | { type: 'context'; percent: number };
