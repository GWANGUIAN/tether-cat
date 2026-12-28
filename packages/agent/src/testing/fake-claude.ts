import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { z } from 'zod';
import { findBundledExecutable } from '../bundled-executable.js';

/** Claude가 한 번에 보내는 답입니다. */
export type FakeReply = readonly (string | { tool: string; input: unknown })[];

const apiRequest = z.object({
  model: z.string(),
  tools: z.array(z.object({ name: z.string(), input_schema: z.unknown() })).default([]),
  messages: z.array(z.object({ role: z.string(), content: z.unknown() })),
});
type ApiRequest = z.output<typeof apiRequest>;

export interface FakeClaude {
  /** `ClaudeRuntime.executable`에 넣습니다. */
  executable: string;
  /** Claude가 받은 요청입니다. */
  requests: readonly ApiRequest[];
  /** 도구 결과로 받은 글을 모두 이은 것입니다. */
  received(): string;
  close(): void;
}

/**
 * 진짜 `claude` 실행 파일을 정해진 답만 하는 가짜 서버에 연결합니다. SDK가 도구를 다루는 방식을 한도를
 * 쓰지 않고 확인합니다. 앱은 `ANTHROPIC_*` 변수를 지우므로, 주소와 가짜 키는 감싸는 실행 파일이 넣습니다.
 */
export async function startFakeClaude(
  folder: string,
  replies: readonly FakeReply[],
): Promise<FakeClaude> {
  const requests: ApiRequest[] = [];
  const server = createServer((request, response) => {
    void respond(request, response, (parsed) => {
      // 제목처럼 도구 없이 묻는 요청은 순서에 넣지 않습니다.
      if (parsed.tools.length === 0) return ['제목'];
      requests.push(parsed);
      return replies[requests.length - 1] ?? ['끝'];
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('no port');

  const executable = join(folder, `claude-${randomUUID()}.mjs`);
  const env = {
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${address.port}`,
    ANTHROPIC_API_KEY: 'fake-key',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  };
  writeFileSync(
    executable,
    `import { spawn } from 'node:child_process';
const child = spawn(${JSON.stringify(findBundledExecutable())}, process.argv.slice(2), {
  stdio: 'inherit',
  env: { ...process.env, ...${JSON.stringify(env)} },
});
child.on('exit', (code) => process.exit(code ?? 1));
process.on('SIGTERM', () => child.kill());
`,
  );
  return {
    executable,
    requests,
    received: () => JSON.stringify(requests.at(-1)?.messages ?? []),
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

async function respond(
  request: IncomingMessage,
  response: ServerResponse,
  reply: (request: ApiRequest) => FakeReply,
): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(z.instanceof(Buffer).parse(chunk));
  const url = request.url ?? '';
  if (!url.startsWith('/v1/messages') || url.includes('count_tokens')) {
    response.writeHead(200, { 'content-type': 'application/json' }).end('{"input_tokens":1}');
    return;
  }
  const parsed = apiRequest.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  const blocks = reply(parsed);
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  const send = (type: string, data: object) =>
    response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  const usage = { input_tokens: 1, output_tokens: 1 };
  const message = { id: `msg_${randomUUID()}`, type: 'message', role: 'assistant', content: [] };
  send('message_start', { message: { ...message, model: parsed.model, stop_reason: null, usage } });
  for (const [index, block] of blocks.entries()) {
    const isText = typeof block === 'string';
    const id = `toolu_${randomUUID().replaceAll('-', '')}`;
    send('content_block_start', {
      index,
      content_block: isText
        ? { type: 'text', text: '' }
        : { type: 'tool_use', id, name: block.tool, input: {} },
    });
    send('content_block_delta', {
      index,
      delta: isText
        ? { type: 'text_delta', text: block }
        : { type: 'input_json_delta', partial_json: JSON.stringify(block.input) },
    });
    send('content_block_stop', { index });
  }
  const isTool = blocks.some((block) => typeof block !== 'string');
  const delta = { stop_reason: isTool ? 'tool_use' : 'end_turn', stop_sequence: null };
  send('message_delta', { delta, usage: { output_tokens: 1 } });
  send('message_stop', {});
  response.end();
}
