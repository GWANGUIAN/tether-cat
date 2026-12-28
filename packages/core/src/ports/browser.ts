import type { MyInfoItem, MyInfoValues, SecretField } from '@tethercat/protocol';
import type { AgentTool } from '../agent/agent-tool.js';
import type { QuestionOutcome, QuestionRequest } from './agent-runner.js';

/** 작업에 쓰는 브라우저입니다. 실제 구현은 `packages/browser`, 테스트 구현은 `core/testing`에 있습니다. */
export interface BrowserPort {
  /** 이 PC에서 쓸 수 있는 브라우저가 있습니다. */
  isAvailable(): boolean;
  /** 실행 하나가 쓸 도구를 만듭니다. 브라우저는 도구를 처음 쓸 때 켭니다. */
  open(host: BrowserHost): BrowserSession;
}

/** 브라우저가 작업에 부탁하는 일입니다. */
export interface BrowserHost {
  /** 작업 폴더의 실제 경로입니다. 이 안의 파일만 올릴 수 있습니다. */
  folder: string;
  /** 폰에서 로그인 값을 받습니다. 받은 값은 저장하거나 기록하지 않습니다. */
  requestSecrets(request: SecretRequest): Promise<SecretOutcome>;
  askQuestions(request: QuestionRequest): Promise<QuestionOutcome>;
  /** 없으면 내 정보를 입력하는 도구를 주지 않습니다. */
  myInfo?: MyInfoAccess;
  /** 화면 캡처를 대화에 남깁니다. */
  showImage(jpeg: Uint8Array, alt: string): Promise<void>;
  /** `folder` 안의 파일을 대화에 남깁니다. */
  showFile(folder: string, path: string): Promise<void>;
}

/** 등록한 내 정보를 웹페이지에 넣고 가리는 데 필요한 것입니다. 값을 에이전트에게 돌려주지 않습니다. */
export interface MyInfoAccess {
  /** 지금 입력해도 되는 값입니다. 스위치를 끄거나 지우면 바로 빠집니다. */
  usable(): Promise<MyInfoValues>;
  /** 화면을 글이나 그림으로 옮길 때 가릴 값입니다. */
  registered(): Promise<MyInfoValues>;
  isAllowedSite(site: string): Promise<boolean>;
  /** 실제로 입력한 뒤에 부릅니다. 항목과 사이트만 과정과 사용 기록에 남습니다. */
  used(items: MyInfoItem[], site: string): Promise<void>;
}

export interface SecretRequest {
  /** 값을 넣을 화면의 실제 도메인입니다. 에이전트가 정한 값을 쓰지 않습니다. */
  host: string;
  reason: string;
  fields: SecretField[];
  signal: AbortSignal;
}
export type SecretOutcome =
  /** 필드의 `name`마다 하나씩입니다. */
  { outcome: 'submitted'; values: Record<string, string> } | { outcome: 'cancelled' | 'expired' };

export interface BrowserSession {
  readonly tools: readonly AgentTool[];
  /** 민감한 칸을 가린 지금 화면(JPEG)입니다. 아직 쓰지 않았거나 볼 수 없으면 `undefined`입니다. */
  capture(): Promise<Uint8Array | undefined>;
  /** 작업이 연 탭을 닫고 다른 작업이 쓸 수 있게 합니다. 받아 둔 로그인 값도 버립니다. */
  close(): Promise<void>;
}
