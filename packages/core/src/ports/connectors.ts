import type {
  ApprovalDevice,
  ApprovalPreview,
  ConnectorLink,
  ConnectorLoginAnswer,
  ConnectorSummary,
  ConnectorTestResult,
} from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';
import type { ToolAction } from '../approvals/decide-approval.js';

/** 메일이나 캘린더 같은 외부 서비스입니다. 실제 구현은 `packages/connectors`에 있습니다. */
export interface ConnectorPort {
  list(): ConnectorSummary[];
  /** 연결을 시작하면 끝납니다. 로그인을 포함한 결과는 `list`의 상태로 알 수 있습니다. */
  connect(connectorId: string, method?: string, openOn?: ApprovalDevice): Promise<void>;
  /** 폰에서 열 승인 화면의 주소와 코드입니다. 기록하지 않습니다. */
  approvalLink(connectorId: string): ConnectorLink;
  /** 폰의 앱이 받은 로그인 답입니다. 기다리는 로그인의 답이 아니면 던집니다. */
  finishLogin(connectorId: string, answer: ConnectorLoginAnswer): void;
  /** 승인했는지 바로 확인합니다. 찾지 못하면 이유를 던집니다. */
  check(connectorId: string): Promise<void>;
  /** 보관한 토큰도 지웁니다. */
  disconnect(connectorId: string): Promise<void>;
  test(connectorId: string): Promise<ConnectorTestResult>;
  /** 실행 하나가 쓸 연동을 준비합니다. 연결하지 못한 연동은 던지지 않고 `unavailable`에 담습니다. */
  open(connectorIds: readonly string[]): Promise<ConnectorSession>;
}

export interface ConnectorSession {
  /** PC 앱이 직접 연결한 서비스의 도구입니다. 토큰은 에이전트에 넘기지 않습니다. */
  tools: readonly AgentTool[];
  hosted: readonly HostedConnector[];
  unavailable: readonly { name: string; reason: string }[];
  /** 연결을 끊습니다. 던지지 않습니다. */
  close(): Promise<void>;
}

/** claude.ai 계정에 연결돼 있어 실행기가 직접 부르는 커넥터입니다. 도구마다 `inspect`로 확인합니다. */
export interface HostedConnector {
  /** 실행기에 등록할 이름입니다. 영문 소문자, 숫자, 밑줄만 씁니다. */
  key: string;
  /** 승인 화면에 보일 이름입니다. */
  name: string;
  server: { id: string; url: string };
  inspect(tool: string, input: unknown): HostedCall;
  /** 실행하며 알게 된 연결 상태입니다. */
  onStatus(status: 'connected' | 'auth_required' | 'error'): void;
}

export interface HostedCall extends Pick<ToolAction, 'risk'> {
  /** 진행 화면에 보일 문장입니다. */
  label: string;
  title: string;
  preview: () => ApprovalPreview;
  /** 있으면 승인도 묻지 않고 거부하며, 이 이유를 에이전트에게 알립니다. */
  refusal?: string;
}

export interface ClaudeConnector {
  id: string;
  url: string;
  name: string;
  status: 'connected' | 'auth_required' | 'error';
}

export interface ClaudeApprovalTarget {
  /** 영문으로 적은 짧은 이름입니다. */
  name: string;
  url: string;
  /** claude.ai의 공식 목록에 있는 이름입니다. */
  directory?: string;
  /** 계정에 이미 추가한 커넥터의 이름입니다. 로그인만 다시 합니다. */
  added?: string;
}

/** PC에 로그인한 Claude 계정의 커넥터를 찾고 연결합니다. */
export interface ClaudeConnectorDirectory {
  list(): Promise<ClaudeConnector[]>;
  account(): Promise<{ signedIn: boolean; email?: string }>;
  /** 서비스를 승인하는 claude.ai 화면의 주소입니다. 이미 연결돼 있으면 없습니다. */
  approvalLink(target: ClaudeApprovalTarget): Promise<string | undefined>;
}
