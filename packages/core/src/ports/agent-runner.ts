import type {
  AppError,
  ApprovalPreview,
  PlanItem,
  Question,
  QuestionAnswers,
  Risk,
  StepKind,
} from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';

/**
 * 에이전트로 작업을 실행합니다. 실제 구현은 `packages/agent`, 테스트 구현은 `core/testing`에 있으며
 * 둘 다 `describeAgentRunner` 규격을 통과해야 합니다.
 */
export interface AgentRunner {
  /** 바로 돌려줍니다. 이벤트는 이 함수가 끝난 뒤에 보냅니다. */
  start(request: AgentRunRequest): AgentRun;
  /** 에이전트가 제목을 정하지 않았을 때 작은 모델로 만듭니다. 만들지 못하면 `undefined`입니다. */
  createTitle(text: string): Promise<string | undefined>;
}

export interface AgentInput {
  id: string;
  text: string;
}

export interface AgentRunRequest {
  /** 순서대로 한 번에 전달합니다. 하나 이상이어야 합니다. */
  inputs: readonly AgentInput[];
  /** 작업 폴더의 실제 경로입니다. 이 폴더 밖의 파일은 읽을 수 없습니다. */
  folder: string;
  /** 있으면 이전 대화를 이어 갑니다. */
  sessionId?: string;
  model?: string;
  tools: readonly AgentTool[];
  /** 제목이 필요하면 `title` 이벤트를 보냅니다. */
  needsTitle: boolean;
  onEvent: (event: AgentEvent) => void;
  /** 위험한 도구를 실행하기 전에 부릅니다. `allowed`가 아니면 실행하지 않습니다. */
  requestApproval: (request: ApprovalRequest) => Promise<ApprovalOutcome>;
  /** 에이전트가 사용자에게 물을 때 부릅니다. 답을 받으면 같은 실행을 이어 갑니다. */
  askQuestions: (request: QuestionRequest) => Promise<QuestionOutcome>;
}

export interface ApprovalRequest {
  risk: Risk;
  title: string;
  preview: ApprovalPreview;
  /** 도구가 끊기면 울립니다. 기다리던 승인은 `cancelled`로 닫힙니다. */
  signal: AbortSignal;
}
export type ApprovalOutcome = 'allowed' | 'denied' | 'cancelled' | 'expired';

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
  /** 완성된 답변입니다. */
  | { type: 'message'; markdown: string }
  | { type: 'step.started'; stepId: string; parentId?: string; kind: StepKind; label: string }
  | { type: 'step.finished'; stepId: string; status: 'done' | 'failed'; detail?: string }
  | { type: 'plan'; items: PlanItem[] }
  | { type: 'title'; title: string };
