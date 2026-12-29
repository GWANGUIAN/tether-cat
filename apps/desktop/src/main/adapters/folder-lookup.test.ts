import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createFolderLookup } from './folder-lookup.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-lookup-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const messages = { folderDenied: '막힘', folderUnanswered: '답 없음' };
const codeAndMessage = (code: string, message: string) => ({ appError: { code, message } });

describe('폴더 확인', () => {
  it('볼 수 있는 폴더는 통과하고, 없는 폴더는 찾지 못합니다', async () => {
    const lookup = createFolderLookup({ messages });
    expect(await lookup.resolveFolder(root)).toBe(root);
    expect(await lookup.resolveFolder(join(root, 'missing'))).toBeUndefined();
    await lookup.assertReadable(root);
  });

  it('권한이 없으면 다시 허용하는 방법을 알립니다', async () => {
    const open = vi.fn<(path: string) => Promise<void>>().mockRejectedValue(new Error('EPERM'));
    const lookup = createFolderLookup({ messages, open });
    await expect(lookup.assertReadable('a')).rejects.toMatchObject(
      codeAndMessage('PERMISSION_DENIED', '막힘'),
    );
  });

  it('권한을 묻는 창에 답하지 않아도 끝나고, 창과 스레드를 더 쓰지 않습니다', async () => {
    let answer: (() => void) | undefined;
    const open = vi.fn<(path: string) => Promise<void>>(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const lookup = createFolderLookup({ messages, open, timeoutMs: 20 });
    const results = await Promise.allSettled(
      ['a', 'a', 'b'].map((path) => lookup.assertReadable(path)),
    );
    for (const result of results) {
      expect(result).toMatchObject({
        reason: codeAndMessage('PERMISSION_DENIED', '답 없음'),
      });
    }
    expect(open.mock.calls).toEqual([['a']]);

    answer?.();
    await vi.waitFor(() => expect(open.mock.calls).toEqual([['a'], ['b']]));
    answer?.();
    open.mockResolvedValue();
    await lookup.assertReadable('a');
  });
});
