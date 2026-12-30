import { describe, expect, it, vi } from 'vitest';
import { readApprovalLink } from './claude-approval-link.js';

const target = { name: 'linear', url: 'https://mcp.linear.app/mcp' };
const connectorsPage = 'https://claude.ai/customize/connectors';
const printing = (stdout: string, exitCode = 0) =>
  vi.fn<(args: readonly string[]) => Promise<{ exitCode: number; stdout: string }>>(async () => ({
    exitCode,
    stdout,
  }));

describe('승인 화면의 주소', () => {
  it('추가한 적 없는 서비스는 `add --web`의 주소를 쓴다', async () => {
    const link = 'https://claude.ai/customize/connectors?needed=linear&return=terminal';
    const run = printing(`Linear is in the directory.\n  ${link}\n\nSign in as me@example.com`);
    expect(await readApprovalLink(run, target)).toBe(link);
    expect(run).toHaveBeenCalledWith(['mcp', 'add', '--web', 'linear', target.url]);
  });

  it('이미 추가한 서비스는 로그인만 다시 한다', async () => {
    const link = 'https://claude.ai/api/organizations/o/mcp/start-auth/s?product_surface=sdk-cli';
    const run = printing(`Visit this URL to authorize:\n  ${link}\n`);
    expect(await readApprovalLink(run, { ...target, added: 'Linear' })).toBe(link);
    expect(run).toHaveBeenCalledWith(['mcp', 'login', 'claude.ai Linear', '--no-browser']);
  });

  it('이미 연결돼 있으면 주소가 없다', async () => {
    const run = printing('A connector at that address is already connected on claude.ai.');
    expect(await readApprovalLink(run, target)).toBeUndefined();
  });

  it.each([
    'https://claude.ai.evil.test/customize',
    'https://claude.ai@evil.test/',
    'https://me@claude.ai/customize',
    'http://claude.ai/customize',
    'https://claude.ai:8443/customize',
    '알 수 없는 출력',
  ])('claude.ai의 주소가 아니면 문서에 있는 주소를 쓴다: %s', async (output) => {
    expect(await readApprovalLink(printing(output), target)).toBe(connectorsPage);
  });

  it('명령을 쓸 수 없으면 공식 목록의 서비스 화면이나 커넥터 화면을 연다', async () => {
    const failed = printing('', 1);
    expect(await readApprovalLink(failed, { ...target, directory: 'linear' })).toBe(
      'https://claude.ai/directory/connectors/linear',
    );
    expect(await readApprovalLink(failed, target)).toBe(connectorsPage);
  });
});
