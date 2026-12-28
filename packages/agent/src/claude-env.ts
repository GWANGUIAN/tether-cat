/**
 * 공식 실행 파일에 넘길 환경 변수입니다. 다른 Claude 프로그램에서 PC 앱을 켜도 그쪽의 로그인이나
 * API 키가 섞이지 않도록 관련 변수를 모두 빼고, 전용 폴더만 쓰게 합니다.
 */
export function createClaudeEnv(
  base: Readonly<Record<string, string | undefined>>,
  configDir: string,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(base)) {
    if (value !== undefined && !/^(CLAUDE|ANTHROPIC)/i.test(name)) env[name] = value;
  }
  env['CLAUDE_CONFIG_DIR'] = configDir;
  // 작업을 멈추거나 끝낸 뒤에도 계속 실행되는 명령을 만들지 않습니다.
  env['CLAUDE_CODE_DISABLE_BACKGROUND_TASKS'] = '1';
  return env;
}
