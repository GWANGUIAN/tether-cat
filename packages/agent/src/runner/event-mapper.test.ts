import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { defineAgentTool } from '@tethercat/core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { EventMapper } from './event-mapper.js';
import { toRunError } from './run-error.js';
import { cleanTitle } from './title.js';

/** 이 테스트에서 보는 필드만 채운 SDK 메시지입니다. */
const sdk = (value: Record<string, unknown>) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  ({ parent_tool_use_id: null, ...value }) as unknown as SDKMessage;
const assistant = (content: unknown[], rest = {}) =>
  sdk({ type: 'assistant', message: { content }, ...rest });
const use = (id: string, name: string, input: unknown) => ({ type: 'tool_use', id, name, input });
const result = (id: string, output?: unknown, isError = false) =>
  sdk({
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError }] },
    tool_use_result: output,
  });

const search = defineAgentTool({
  name: 'search_mail',
  description: '',
  inputSchema: z.object({ word: z.string() }),
  kind: 'connector',
  risk: 'none',
  label: ({ word }) => `메일에서 ${word} 찾는 중`,
  execute: async () => ({ text: '' }),
});

const cardTool = {
  name: 'present',
  description: '',
  inputSchema: z.object({}),
  kind: 'other' as const,
  risk: 'none' as const,
  label: '',
  execute: async () => ({ text: '' }),
};

const plan = (...items: [string, string][]) => [
  { type: 'plan', items: items.map(([text, status]) => ({ text, status })) },
];

describe('SDK 메시지 변환', () => {
  it('글 조각과 답변만 보내고, 생각과 오류 문구는 보내지 않습니다', () => {
    const mapper = new EventMapper([]);
    const block = (type: string) =>
      sdk({
        type: 'stream_event',
        event: { type: 'content_block_start', content_block: { type } },
      });
    expect(mapper.map(block('text'))).toEqual([{ type: 'text.started' }]);
    expect(mapper.map(block('thinking'))).toEqual([]);
    const delta = { type: 'content_block_delta', delta: { type: 'text_delta', text: '안' } };
    expect(mapper.map(sdk({ type: 'stream_event', event: delta }))).toEqual([
      { type: 'text.delta', text: '안' },
    ]);
    const thinking = { type: 'thinking', thinking: '속마음' };
    const text = { type: 'text', text: '안녕하세요' };
    expect(mapper.map(assistant([thinking, text], { uuid: 'm1' }))).toEqual([
      { type: 'message', markdown: '안녕하세요', checkpoint: 'm1' },
    ]);
    expect(mapper.map(assistant([text], { error: 'rate_limit' }))).toEqual([]);
    expect(mapper.map(assistant([text], { parent_tool_use_id: 'agent' }))).toEqual([]);
  });

  it('대화에 따로 보이는 카드와 질문은 단계로 만들지 않습니다', () => {
    const present = defineAgentTool({ ...cardTool, silent: true });
    const mapper = new EventMapper([present]);
    const calls = [use('1', 'mcp__tethercat__present', {}), use('2', 'AskUserQuestion', {})];
    expect(mapper.map(assistant(calls))).toEqual([]);
    expect(mapper.map(result('1'))).toEqual([]);
    expect(mapper.map(result('2'))).toEqual([]);
  });

  it('도구를 읽기 쉬운 단계로 바꾸고 원래 이름과 결과는 넣지 않습니다', () => {
    const mapper = new EventMapper([search]);
    const started = mapper.map(
      assistant([
        use('1', 'mcp__tethercat__search_mail', { word: '영수증' }),
        use('2', 'Read', { file_path: 'C:\\work\\비밀\\메모.txt' }),
        use('3', 'Unknown', { a: 1 }),
      ]),
    );
    expect(started).toEqual([
      { type: 'step.started', stepId: '1', kind: 'connector', label: '메일에서 영수증 찾는 중' },
      { type: 'step.started', stepId: '2', kind: 'file', label: '메모.txt 파일을 읽는 중' },
      { type: 'step.started', stepId: '3', kind: 'other', label: '작업하는 중' },
    ]);
    expect(mapper.map(result('1'))).toEqual([
      { type: 'step.finished', stepId: '1', status: 'done' },
    ]);
    mapper.refused('2', '거부한 이유');
    expect(mapper.map(result('2', undefined, true))).toEqual([
      { type: 'step.finished', stepId: '2', status: 'failed', detail: '거부한 이유' },
    ]);
    // 시작을 보지 못한 결과는 무시합니다.
    expect(mapper.map(result('1'))).toEqual([]);
  });

  it('할 일 도구는 단계 대신 할 일 목록으로 바꿉니다', () => {
    const mapper = new EventMapper([]);
    const run = (id: string, name: string, input: unknown, output?: unknown) => [
      ...mapper.map(assistant([use(id, name, input)])),
      ...mapper.map(result(id, output)),
    ];
    expect(run('1', 'TaskCreate', { subject: '씻기' }, { task: { id: '7' } })).toEqual(
      plan(['씻기', 'pending']),
    );
    expect(run('2', 'TaskCreate', { subject: '자르기' }, { task: { id: '8' } })).toEqual(
      plan(['씻기', 'pending'], ['자르기', 'pending']),
    );
    expect(run('3', 'TaskUpdate', { taskId: '7', status: 'completed' })).toEqual(
      plan(['씻기', 'completed'], ['자르기', 'pending']),
    );
    expect(run('4', 'TaskUpdate', { taskId: '8', status: 'deleted' })).toEqual(
      plan(['씻기', 'completed']),
    );
    expect(run('5', 'TaskUpdate', { taskId: '1', status: 'completed' })).toEqual([]);
  });
});

describe('오류와 제목', () => {
  it('로그인, 한도, 그 밖의 실패를 구분합니다', () => {
    expect(toRunError('authentication_failed').code).toBe('CLAUDE_LOGIN_REQUIRED');
    expect(toRunError('rate_limit').code).toBe('USAGE_LIMIT');
    expect(
      toRunError('rate_limit', { status: 'rejected', resetsAt: 1_798_458_000 }).message,
    ).toContain('초기화됩니다');
    expect(toRunError(undefined)).toMatchObject({ code: 'RUN_FAILED', retryable: true });
  });

  it('제목의 따옴표와 설명을 떼고 길이를 줄입니다', () => {
    expect(cleanTitle('"제주 여행 준비."\n설명')).toBe('제주 여행 준비');
    expect(cleanTitle(' \n')).toBeUndefined();
    expect(cleanTitle('가'.repeat(100))).toHaveLength(40);
  });
});
