import { visibleText } from '@tethercat/core';
import { z } from 'zod';
import { describeCare } from '../commands/care-reason.js';
import { checkPaths } from '../commands/check-paths.js';
import { classifyCommand, type Shell } from '../commands/classify-command.js';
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

/**
 * 명령은 언제나 `command`이고, 되돌리기 어렵거나 무엇을 하는지 알 수 없으면 `needsCare`입니다. 어떤
 * 권한에서 묻지 않는지는 `decideApproval`이 정합니다.
 */
export async function inspectCommand(
  shell: Shell,
  raw: unknown,
  { files, cwd }: CallContext,
): Promise<InspectedCall> {
  const input = commandInput.parse(raw);
  const { command, description = '' } = input;
  const found = classifyCommand(command, shell);
  const care = found.care ?? (await checkPaths(found.paths, { files, cwd }));
  return {
    risk: 'command',
    ...(care && { needsCare: true }),
    title: t('runner.run-this-command'),
    preview: () => ({
      facts: [
        ...(care ? [{ label: t('runner.why-it-asks'), value: describeCare(care) }] : []),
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
