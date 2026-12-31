import { visibleText } from '@tethercat/core';
import { z } from 'zod';
import type { CallContext, InspectedCall } from './inspected-call.js';
import { t } from '../messages/index.js';

/**
 * 화면에 보여 주지 않는 선택 사항이 있으면 받지 않습니다. 백그라운드 명령은 작업을 멈추거나 끝낸
 * 뒤에도 계속 실행되므로 막습니다.
 */
const commandInput = z.strictObject({
  command: z.string().min(1),
  description: z.string().optional(),
  timeout: z.number().optional(),
  run_in_background: z.literal(false).optional(),
  dangerouslyDisableSandbox: z.literal(false).optional(),
});

/** 명령은 안전한지 짐작하지 않고 언제나 `command`로 봅니다. */
export async function inspectCommand(raw: unknown, { cwd }: CallContext): Promise<InspectedCall> {
  const input = commandInput.parse(raw);
  const { command, description = '' } = input;
  return {
    risk: 'command',
    title: t('runner.run-this-command'),
    preview: () => ({
      facts: [
        { label: t('runner.location'), value: visibleText(cwd) },
        ...(description === ''
          ? []
          : [{ label: t('runner.claudes-note'), value: visibleText(description) }]),
      ],
      body: visibleText(command),
    }),
    outgoing: command,
    input,
  };
}
