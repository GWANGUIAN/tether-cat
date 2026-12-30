import type { AgentTool } from '@tethercat/core';
import type { Risk } from '@tethercat/protocol';

export type ToolInput = Readonly<Record<string, unknown>>;

/** 앱이 정한 도구의 위험도입니다. 서버가 알려 주는 정보보다 우선합니다. */
export interface ToolRule {
  /** 진행 화면에 보일 문장입니다. 예: "Gmail에서 메일을 찾는 중" */
  label: string;
  /** 승인 화면의 제목입니다. 보기만 하는 도구에는 없어도 됩니다. */
  title?: string;
  /** 같은 도구라도 입력에 따라 위험도가 다르면 함수로 정합니다. */
  risk: Risk | 'none' | ((input: ToolInput) => Risk | 'none');
  /** 승인 화면이 실제로 할 일을 다 보여 줄 수 없는 입력입니다. 에이전트에게 알릴 이유를 돌려줍니다. */
  refuse?: (input: ToolInput) => string | undefined;
}

/** 승인 화면에 보일 입력의 이름입니다. 여기에 없는 입력도 원래 이름으로 모두 보여 줍니다. */
export type FieldLabels = Readonly<
  Record<string, string | { label: string; format: (value: unknown) => string }>
>;

export interface OAuthSetup {
  scopes?: readonly string[];
  /** 로그인을 맡은 서버입니다. 있으면 연동 서버가 다른 곳을 알려 줘도 이 서버만 씁니다. */
  issuer?: string;
  /** 사용자가 서비스에 직접 등록해야 하는 앱입니다. 없으면 자동으로 등록합니다. */
  client?: ManualClient;
  authorizeParams?: Readonly<Record<string, string>>;
  /**
   * 서비스가 안드로이드 앱의 주소로 돌아오는 등록을 받습니다. 실제로 등록해 확인한 서비스에만 넣습니다.
   */
  returnsToApp?: boolean;
}

/** 화면의 코드를 서비스에 넣는 로그인입니다. 테더캣 이름으로 등록한 앱을 모두 함께 씁니다. */
export interface DeviceSetup {
  issuer: string;
  /** 공개해도 되는 값입니다. 이 방식에는 비밀번호가 필요 없습니다. */
  clientId: string;
  scopes: readonly string[];
}

export interface ManualClient {
  /** 같은 앱을 함께 쓰는 연동을 묶습니다. 영문 소문자만 씁니다. */
  group: string;
  /** PC 화면에 보일 이름입니다. */
  name: string;
  help: readonly string[];
}

export type ConnectionMethod =
  /** claude.ai에 이미 연결한 커넥터입니다. `url`의 호스트가 같은 것을 찾습니다. */
  | {
      kind: 'claude-ai';
      url: string;
      /** claude.ai의 공식 목록에 있는 이름입니다. 공식 명령을 쓸 수 없을 때 이 화면을 엽니다. */
      directory?: string;
    }
  /** 공식 원격 MCP입니다. `oauth`가 없으면 서버가 로그인을 요구할 때만 로그인합니다. */
  | {
      kind: 'remote-mcp';
      url: string;
      /** 서버에 늘 함께 보내는 값입니다. 비밀 값은 넣지 않습니다. */
      headers?: Readonly<Record<string, string>>;
      oauth?: OAuthSetup;
      /** 있으면 `oauth` 대신 코드로 로그인합니다. */
      device?: DeviceSetup;
    }
  /** 공식 API를 감싼 앱의 도구입니다. 토큰은 `origins`에만 보냅니다. */
  | {
      kind: 'builtin';
      origins: readonly string[];
      oauth: OAuthSetup & { issuer: string };
      createTools: (fetch: typeof globalThis.fetch) => AgentTool[];
    };

/** 연동 하나입니다. 이 데이터를 목록에 더하면 화면과 실행기에 모두 나타납니다. */
export interface CatalogEntry {
  /** 영문 소문자, 숫자, `-`만 씁니다. */
  id: string;
  name: string;
  category: string;
  description: string;
  recommended?: boolean;
  /** 앞의 방식을 권합니다. */
  methods: readonly ConnectionMethod[];
  /** 바로 할 수 있는 일과 승인을 받고 하는 일입니다. */
  abilities: { read: readonly string[]; ask: readonly string[] };
  /** 도구마다의 규칙입니다. 여기에 없는 도구는 늘 승인을 받습니다. */
  tools: Readonly<Record<string, ToolRule>>;
  /**
   * 연결해도 쓰지 않는 도구입니다. 계정, 권한, 결제, 비밀 키에 영향을 주는 도구를 넣습니다.
   * `unlisted`면 `tools`에 없는 도구를 모두 끕니다.
   */
  off?: readonly string[] | 'unlisted';
  fields?: FieldLabels;
  /** 길어서 승인 화면의 본문에 보일 입력입니다. */
  bodyFields?: readonly string[];
  help: readonly string[];
  /** 주소와 도구를 확인한 공식 문서와 날짜입니다. */
  source: { url: string; checkedAt: string };
  /** 실제 계정으로 연결해 본 날짜입니다. 없으면 화면에 "확인 전"으로 보입니다. */
  verifiedAt?: string;
}
