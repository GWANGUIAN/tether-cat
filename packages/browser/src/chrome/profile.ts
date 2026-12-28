import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

const jsonObject = z.record(z.string(), z.unknown());

/**
 * Chrome이 비밀번호와 카드를 저장하거나 자동으로 채우지 않게 합니다. 자동으로 채운 값은 앱이 비밀 값인지
 * 알 수 없습니다. 로그인 상태(쿠키)는 그대로 남습니다.
 */
export async function prepareProfile(profileDir: string): Promise<void> {
  const file = join(profileDir, 'Default', 'Preferences');
  const saved = await readFile(file, 'utf8').catch(() => '{}');
  const preferences = parseObject(saved);
  const section = (name: string) => jsonObject.safeParse(preferences[name]).data ?? {};
  await mkdir(join(profileDir, 'Default'), { recursive: true });
  await writeFile(
    file,
    JSON.stringify({
      ...preferences,
      credentials_enable_service: false,
      credentials_enable_autosignin: false,
      profile: { ...section('profile'), password_manager_enabled: false },
      autofill: { ...section('autofill'), profile_enabled: false, credit_card_enabled: false },
    }),
  );
}

function parseObject(text: string): Record<string, unknown> {
  try {
    return jsonObject.parse(JSON.parse(text));
  } catch {
    // 깨진 설정은 Chrome도 버리고 새로 만듭니다.
    return {};
  }
}
