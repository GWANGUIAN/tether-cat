import { expect, it } from 'vitest';
import { describeCommand, splitCommand } from './local-command.js';

it('따옴표로 묶은 경로와 인자를 나눈다', () => {
  expect(splitCommand('"C:\\My Files\\node.exe" server.js --name="a b" ""')).toEqual({
    command: 'C:\\My Files\\node.exe',
    args: ['server.js', '--name=a b', ''],
  });
});

it('따옴표의 짝이 맞지 않으면 받지 않는다', () => {
  expect(() => splitCommand('node "a')).toThrow('INVALID_INPUT');
});

it('숨은 문자를 드러낸다', () => {
  expect(describeCommand({ command: 'npx', args: ['a\u202eb'] })).toBe('npx\na\\u202eb');
});
