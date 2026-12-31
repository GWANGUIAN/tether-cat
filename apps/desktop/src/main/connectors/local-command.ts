import { visibleText } from '@tethercat/core';
import { AppErrorException, createAppError } from '@tethercat/protocol';
import { t } from '../../messages/index.js';

export interface LocalCommand {
  command: string;
  args: string[];
}

/** 한 줄로 적은 명령을 나눕니다. 셸을 거치지 않으므로 따옴표만 다루고 `\`는 경로로 봅니다. */
export function splitCommand(text: string): LocalCommand {
  const parts = [...text.matchAll(/(?:"[^"]*"|[^\s"])+/g)].map(([part]) =>
    part.replaceAll('"', ''),
  );
  const [command, ...args] = parts;
  if (!command || (text.split('"').length - 1) % 2 !== 0) {
    throw new AppErrorException(
      createAppError('INVALID_INPUT', t('connectors.check-command-quotation-marks-must')),
    );
  }
  return { command, args };
}

/** 나눈 그대로 한 줄에 하나씩 보여 줘, 실행할 것과 다르게 보이지 않게 합니다. */
export const describeCommand = ({ command, args }: LocalCommand): string =>
  [command, ...args].map((part) => visibleText(part).replaceAll('\n', '\\n')).join('\n');
