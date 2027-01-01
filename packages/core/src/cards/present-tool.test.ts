import { AppErrorException, type Card, cardDefinitions, createAppError } from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { createPresentTool, MAX_CARD_LENGTH } from './present-tool.js';

const signal = new AbortController().signal;

function setUp() {
  const shown: Card[] = [];
  const tool = createPresentTool({
    show: (card) => shown.push(card),
    addFile: async (path) => {
      if (path !== 'a.txt') {
        throw new AppErrorException(createAppError('PATH_NOT_ALLOWED', '폴더 밖입니다.'));
      }
      return { name: path, blobId: crypto.randomUUID(), size: 1, mime: 'text/plain' };
    },
  });
  return {
    tool,
    shown,
    present: async (card: unknown) => (await tool.inspect({ card }, { signal })).execute('rule'),
  };
}

const facts = { kind: 'facts', facts: [{ label: '번호', value: '12' }] };

describe('present 도구', () => {
  it('종류마다 언제 쓰는지 설명합니다', () => {
    const { description } = setUp().tool;
    for (const kind of Object.keys(cardDefinitions)) expect(description).toContain(`- ${kind}: `);
    // 매 요청에 들어가므로 길어지면 사용량이 늘어납니다.
    expect(description.length).toBeLessThan(1_500);
  });

  it('틀린 곳을 알려 고치게 하고, 두 번 이어서 틀리면 글로 답하게 합니다', async () => {
    const { present, shown } = setUp();
    const table = { kind: 'table', columns: [{ label: '도시' }], rows: [['제주', '남는 칸']] };
    const first = await present(table);
    expect(first).toMatchObject({ isError: true });
    expect(first.text).toContain('rows: 모든 행의 칸 수');
    expect(first.text).toContain('다시 부르세요');
    expect((await present({ kind: 'chart' })).text).toContain('글로 답하세요');
    expect((await present(facts)).isError).toBe(true);
    expect(shown).toEqual([]);
  });

  it('고쳐서 보여 주면 다시 처음부터 셉니다', async () => {
    const { present, shown } = setUp();
    await present({ kind: 'facts', facts: [] });
    expect((await present(facts)).isError).not.toBe(true);
    expect((await present({ kind: 'facts', facts: [] })).text).toContain('다시 부르세요');
    expect(shown).toEqual([facts]);
  });

  it('너무 큰 카드와 보낼 수 없는 파일은 이유를 알립니다', async () => {
    const huge = { kind: 'notice', tone: 'info', title: '글', body: 'a'.repeat(MAX_CARD_LENGTH) };
    expect((await setUp().present(huge)).text).toContain('너무 깁니다');
    const { present, shown } = setUp();
    expect((await present({ kind: 'files', paths: ['../b.txt'] })).text).toContain('폴더 밖');
    await present({ kind: 'files', paths: ['a.txt'] });
    expect(shown).toMatchObject([{ kind: 'files', files: [{ name: 'a.txt' }] }]);
  });
});
