import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js';

export interface FakeTool extends Partial<Tool> {
  name: string;
  result?: string;
  /** 실행하기 전에 한 번 더 묻습니다. */
  confirms?: boolean;
}

export interface FakeServiceOptions {
  tools: FakeTool[];
  /** `false`면 로그인 없이 씁니다. */
  requiresLogin?: boolean;
  /** 토큰의 수명(초)입니다. */
  expiresIn?: number;
  /** 로그인할 때 요청하라고 알리는 권한입니다. */
  scopes?: string[];
  /** 토큰을 받을 때 앱을 확인하는 방법입니다. */
  authMethods?: string[];
  /** GitHub처럼 갱신을 거절할 때도 200으로 답합니다. */
  refusesWithOk?: boolean;
}

const DEVICE_CODE = 'device-code-secret';
export const USER_CODE = 'ABCD-1234';

/** 로그인과 MCP를 함께 제공하는 가짜 서비스입니다. 실제 HTTP로 이 PC에서만 엽니다. */
export class FakeService {
  /** 실행한 도구 호출입니다. 확인을 거절당한 호출은 없습니다. */
  readonly calls: { name: string; input: unknown }[] = [];
  readonly confirmations: string[] = [];
  readonly authorizeRequests: URLSearchParams[] = [];
  readonly tokenRequests: URLSearchParams[] = [];
  readonly revoked: string[] = [];
  /** 로그인한 MCP 요청의 헤더입니다. */
  readonly mcpHeaders: IncomingHttpHeaders[] = [];
  /** 지금 통하는 토큰입니다. */
  readonly accessTokens = new Set<string>();
  readonly refreshTokens = new Set<string>();
  /** 로그인 화면에서 사용자가 누른 것입니다. */
  answer: 'allow' | 'deny' = 'allow';
  isTokenEndpointDown = false;
  /** 코드로 로그인할 때 사용자가 한 일입니다. */
  deviceAnswer: 'waiting' | 'allow' | 'deny' = 'waiting';
  readonly deviceRequests: URLSearchParams[] = [];
  readonly #options: FakeServiceOptions;
  readonly #server: Server;
  readonly #sessions = new Map<string, StreamableHTTPServerTransport>();
  readonly #codes = new Map<string, string>();

  private constructor(options: FakeServiceOptions) {
    this.#options = options;
    this.#server = createServer((request, response) => {
      this.#handle(request, response).catch(() => response.writeHead(500).end());
    });
  }

  static async start(options: FakeServiceOptions): Promise<FakeService> {
    const service = new FakeService(options);
    service.#server.listen(0, '127.0.0.1');
    await once(service.#server, 'listening');
    return service;
  }

  get origin(): string {
    const address = this.#server.address();
    if (address === null || typeof address === 'string') throw new Error('not listening');
    return `http://127.0.0.1:${address.port}`;
  }

  get url(): string {
    return `${this.origin}/mcp`;
  }

  /** 지금까지 내준 액세스 토큰을 모두 무효로 만듭니다. */
  expireAccessTokens(): void {
    this.accessTokens.clear();
  }

  /** 사용자의 브라우저처럼 로그인 화면을 열고 돌아옵니다. */
  readonly openBrowser = async (url: string): Promise<void> => {
    await (await fetch(url)).text();
  };

  async close(): Promise<void> {
    this.#server.closeAllConnections();
    this.#server.close();
    await once(this.#server, 'close');
  }

  async #handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', this.origin);
    const json = (body: unknown, status = 200) =>
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    switch (url.pathname) {
      case '/.well-known/oauth-protected-resource/mcp':
        json({
          resource: this.url,
          authorization_servers: [this.origin],
          scopes_supported: this.#options.scopes,
        });
        return;
      case '/.well-known/oauth-authorization-server':
        json({
          issuer: this.origin,
          authorization_endpoint: `${this.origin}/authorize`,
          token_endpoint: `${this.origin}/token`,
          registration_endpoint: `${this.origin}/register`,
          revocation_endpoint: `${this.origin}/revoke`,
          device_authorization_endpoint: `${this.origin}/device/code`,
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: this.#options.authMethods ?? [
            'none',
            'client_secret_post',
          ],
        });
        return;
      case '/register':
        json(
          {
            ...parseObject(await read(request)),
            client_id: `client-${randomUUID()}`,
            ...(this.#options.authMethods && { client_secret: 'issued-secret' }),
          },
          201,
        );
        return;
      case '/device/code':
        this.deviceRequests.push(new URLSearchParams(await read(request)));
        json({
          device_code: DEVICE_CODE,
          user_code: USER_CODE,
          verification_uri: `${this.origin}/device`,
          expires_in: 900,
          interval: 0.02,
        });
        return;
      case '/authorize':
        this.#authorize(url.searchParams, response);
        return;
      case '/token':
        this.#issue(new URLSearchParams(await read(request)), json);
        return;
      case '/revoke':
        this.revoked.push(new URLSearchParams(await read(request)).get('token') ?? '');
        response.writeHead(200).end();
        return;
      case '/mcp':
        await this.#handleMcp(request, response);
        return;
      default:
        response.writeHead(404).end();
    }
  }

  #authorize(params: URLSearchParams, response: ServerResponse): void {
    this.authorizeRequests.push(params);
    const back = new URL(params.get('redirect_uri') ?? '');
    back.searchParams.set('state', params.get('state') ?? '');
    if (this.answer === 'allow') {
      const code = randomUUID();
      this.#codes.set(code, params.get('code_challenge') ?? '');
      back.searchParams.set('code', code);
    } else {
      back.searchParams.set('error', 'access_denied');
    }
    response.writeHead(302, { location: back.href }).end();
  }

  #issue(params: URLSearchParams, json: (body: unknown, status?: number) => void): void {
    this.tokenRequests.push(params);
    if (this.isTokenEndpointDown) return json({ error: 'temporarily_unavailable' }, 503);
    if (params.get('device_code') !== null) {
      // GitHub처럼 기다리는 동안에도 200으로 답합니다.
      if (params.get('device_code') !== DEVICE_CODE) return json({ error: 'bad_device_code' });
      if (this.deviceAnswer === 'waiting') return json({ error: 'authorization_pending' });
      if (this.deviceAnswer === 'deny') return json({ error: 'access_denied' });
    } else if (params.get('grant_type') === 'refresh_token') {
      // 한 번 쓴 갱신 토큰은 다시 쓸 수 없습니다.
      if (!this.refreshTokens.delete(params.get('refresh_token') ?? '')) {
        return this.#options.refusesWithOk
          ? json({ error: 'bad_refresh_token' })
          : json({ error: 'invalid_grant' }, 400);
      }
    } else {
      const challenge = this.#codes.get(params.get('code') ?? '');
      const verifier = createHash('sha256')
        .update(params.get('code_verifier') ?? '')
        .digest('base64url');
      if (challenge !== verifier) return json({ error: 'invalid_grant' }, 400);
    }
    const accessToken = `access-${randomUUID()}`;
    const refreshToken = `refresh-${randomUUID()}`;
    this.accessTokens.add(accessToken);
    this.refreshTokens.add(refreshToken);
    const claims = Buffer.from(JSON.stringify({ email: 'me@example.com' })).toString('base64url');
    json({
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: this.#options.expiresIn ?? 3600,
      id_token: `header.${claims}.signature`,
    });
  }

  async #handleMcp(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const token = request.headers.authorization?.replace('Bearer ', '') ?? '';
    if ((this.#options.requiresLogin ?? true) && !this.accessTokens.has(token)) {
      response.writeHead(401, { 'www-authenticate': 'Bearer' }).end();
      return;
    }
    this.mcpHeaders.push(request.headers);
    const sessionId = request.headers['mcp-session-id'];
    let transport = typeof sessionId === 'string' ? this.#sessions.get(sessionId) : undefined;
    if (!transport) {
      const created = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => void this.#sessions.set(id, created),
      });
      transport = created;
      await this.#createServer().connect(created);
    }
    await transport.handleRequest(request, response);
  }

  #createServer(): McpServer {
    const instance = new McpServer({ name: 'fake', version: '1' }, { capabilities: { tools: {} } });
    const { server } = instance;
    server.setRequestHandler(ListToolsRequestSchema, () => ({
      tools: this.#options.tools.map(({ result: _r, confirms: _c, ...tool }) => ({
        inputSchema: { type: 'object' as const },
        ...tool,
      })),
    }));
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const tool = this.#options.tools.find(({ name }) => name === params.name);
      if (tool?.confirms) {
        const { action } = await server.elicitInput({
          message: 'continue?',
          requestedSchema: { type: 'object', properties: {} },
        });
        this.confirmations.push(action);
        if (action !== 'accept') {
          return { content: [{ type: 'text', text: 'declined' }], isError: true };
        }
      }
      this.calls.push({ name: params.name, input: params.arguments });
      return { content: [{ type: 'text', text: tool?.result ?? 'ok' }] };
    });
    return instance;
  }
}

async function read(request: IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of request) body += String(chunk);
  return body;
}

function parseObject(text: string): object {
  const value: unknown = JSON.parse(text);
  return typeof value === 'object' && value !== null ? value : {};
}
