import type { ApprovalPreview, ConnectorSummary, ConnectorTestResult } from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';
import type { ToolAction } from '../approvals/decide-approval.js';

/** 메일이나 캘린더 같은 외부 서비스입니다. 실제 구현은 `packages/connectors`에 있습니다. */
export interface ConnectorPort {
  list(): ConnectorSummary[];
  /** 연결을 시작하면 끝납니다. 로그인을 포함한 결과는 `list`의 상태로 알 수 있습니다. */
  connect(connectorId: string, method?: string): Promise<void>;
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

/** 사용자가 claude.ai에 연결해 둔 커넥터를 찾습니다. */
export interface ClaudeConnectorDirectory {
  list(): Promise<ClaudeConnector[]>;
}
