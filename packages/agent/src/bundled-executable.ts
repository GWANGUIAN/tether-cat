import { createRequire } from 'node:module';

/**
 * Agent SDK와 함께 설치된 공식 실행 파일의 위치입니다. 개발 실행과 설치 파일을 만들 때만 씁니다.
 * 설치된 앱에는 `node_modules`가 없으므로 PC 앱이 함께 넣은 파일의 위치를 직접 넘깁니다.
 */
export function findBundledExecutable(
  platform: string = process.platform,
  arch: string = process.arch,
): string {
  // 실행 파일은 SDK의 선택 의존성이라 pnpm에서는 SDK의 위치에서만 찾을 수 있습니다.
  const sdk = createRequire(import.meta.url).resolve('@anthropic-ai/claude-agent-sdk');
  const file = platform === 'win32' ? 'claude.exe' : 'claude';
  return createRequire(sdk).resolve(`@anthropic-ai/claude-agent-sdk-${platform}-${arch}/${file}`);
}
