import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { refOf } from '../testing/driver.js';
import { allow, useBrowser } from '../testing/use-browser.js';

const browser = useBrowser();
const { call, click, open } = browser;

describe('화면과 파일', () => {
  it('페이지에 숨긴 지시문은 데이터로 감싸고, 닫는 표시를 흉내 내지 못하게 한다', async () => {
    const screen = await open('/injected');
    expect(screen.match(/<\/web_page>/g)).toHaveLength(1);
    expect(screen.trimEnd().endsWith('</web_page>')).toBe(true);
  });

  it('새 탭으로 옮기고, 탭을 바꾸거나 닫는다', async () => {
    await open('/links');
    expect(await click('link "Popup"')).toContain('새 탭입니다.');
    expect(await call('browser_tabs', { action: 'list' })).toMatch(/0: .*\n1: \(지금\)/);
    expect(await call('browser_tabs', { action: 'select', index: 0 })).toContain('링크');
    expect((await call('browser_tabs', { action: 'close', index: 1 })).split('\n')).toHaveLength(1);
  });

  it('내려받은 파일은 전용 폴더에 안전한 이름으로 두고, 작업 폴더에는 덮어쓰지 않는다', async () => {
    browser.get().answers.approve = allow;
    await open('/links');
    await click('link "File"');
    // 다른 테스트와 함께 돌면 내려받기가 늦게 끝납니다.
    const name = await vi.waitFor(
      async () => {
        const list = await call('browser_downloads');
        expect(list).not.toBe('내려받은 파일이 없습니다.');
        return list;
      },
      { timeout: 4_000 },
    );
    expect(name).not.toMatch(/[\\/\u202e]/);
    await call('browser_show_download', { name });
    expect(browser.get().state.files).toHaveLength(1);
    const save = (path: string) => call('browser_save_download', { name, path });
    expect(await save('a.txt')).toContain('저장했습니다');
    expect(await readFile(join(browser.get().folder, 'a.txt'), 'utf8')).toBe('내려받은 내용');
    expect(await save('a.txt')).toContain('저장하지 못했습니다');
    expect(await save('../b.txt')).toContain('작업 폴더 밖');
  });

  it('작업 폴더의 파일만, 승인받은 내용 그대로 올린다', async () => {
    const file = join(browser.get().folder, 'report.txt');
    await writeFile(file, 'original');
    const ref = refOf(await open('/upload'), 'button "첨부"');
    expect(await call('browser_upload', { ref, files: ['../secret.txt'] })).toContain(
      '작업 폴더 밖',
    );
    await call('browser_upload', { ref, files: ['report.txt'] });
    expect(browser.get().state.approvals).toHaveLength(1);
    browser.get().answers.approve = async () => {
      await writeFile(file, 'changed!');
      return { outcome: 'allowed', by: 'user' };
    };
    await call('browser_upload', { ref, files: ['report.txt'] });
    await click('button "등록"');
    expect(browser.get().site.actions[0]).toContain('original');
  });

  it('쓰기 전과 사용자가 PC에서 하는 동안에는 화면을 보내지 않는다', async () => {
    expect(await browser.get().session.capture()).toBeUndefined();
    await open('/shop');
    expect((await browser.get().session.capture())?.length).toBeGreaterThan(1_000);
    let during: Uint8Array | undefined;
    browser.get().answers.question = async () => {
      during = await browser.get().session.capture();
      return '다 했어요';
    };
    expect(await call('browser_ask_user', { task: '캡차를 풀어 주세요' })).toContain('직접 마쳤');
    expect(during).toBeUndefined();
    expect(browser.get().state.questions[0]).toContain('캡차를 풀어 주세요');
  });
});
