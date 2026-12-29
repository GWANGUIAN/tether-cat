import { readFile } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import { protocol } from 'electron';

const SCHEME = 'app';
export const RENDERER_ORIGIN = `${SCHEME}://tethercat`;

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  // Radix가 위치를 style 속성으로 정합니다.
  "style-src 'self' 'unsafe-inline'",
  // 채팅의 그림은 받은 바이트로 만든 주소(`blob:`)로 보여 줍니다.
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** `file://`은 다른 로컬 파일까지 읽을 수 있어 앱 화면만 주는 전용 주소를 씁니다. 준비 전에 부릅니다. */
export function declareRendererScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
}

export function serveRenderer(rendererDir: string): void {
  protocol.handle(SCHEME, async (request) => {
    const file = resolveRendererFile(rendererDir, request.url);
    if (!file) return new Response(null, { status: 404 });
    try {
      return new Response(new Uint8Array(await readFile(file.path)), {
        headers: {
          'Content-Type': file.type,
          'Content-Security-Policy': contentSecurityPolicy,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      // 없는 파일입니다.
      return new Response(null, { status: 404 });
    }
  });
}

function resolveRendererFile(
  root: string,
  url: string,
): { path: string; type: string } | undefined {
  const { host, pathname } = new URL(url);
  if (`${SCHEME}://${host}` !== RENDERER_ORIGIN) return undefined;
  const path = resolve(join(root, decodeURIComponent(pathname)));
  if (relative(root, path).startsWith('..')) return undefined;
  const type = mimeTypes[extname(path)];
  return type === undefined ? undefined : { path, type };
}
