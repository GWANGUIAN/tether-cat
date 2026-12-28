import { useState } from 'react';
import { usePlatform } from './platform-context.js';

const KEY = 'secret-input';

export interface SecretInputSetting {
  enabled: boolean;
  /** 설정에서 바꿀 수 있는 기기에만 있습니다. */
  change?: (enabled: boolean) => void;
}

/** 이 폰에서 로그인 값을 입력할지 정합니다. 비밀 값이 아니라 켜고 끈 상태만 저장합니다. */
export function useSecretInput(): SecretInputSetting {
  const { secretInput } = usePlatform();
  const [enabled, setEnabled] = useState(() => localStorage.getItem(KEY) === 'on');
  if (secretInput === 'always') return { enabled: true };
  return {
    enabled,
    change: (next) => {
      if (next) localStorage.setItem(KEY, 'on');
      else localStorage.removeItem(KEY);
      setEnabled(next);
    },
  };
}
