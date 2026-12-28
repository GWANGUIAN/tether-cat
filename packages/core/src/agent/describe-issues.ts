import type { z } from 'zod';

/** 같은 실수가 되풀이된 긴 입력에서도 이유를 짧게 돌려줍니다. */
const MAX_ISSUES = 5;

/** 에이전트가 입력을 고칠 수 있게 틀린 곳과 이유를 적습니다. */
export function describeIssues({ issues }: z.ZodError): string {
  return issues
    .slice(0, MAX_ISSUES)
    .map(({ path, message }) => `${path.join('.') || '입력'}: ${message}`)
    .join('\n');
}
