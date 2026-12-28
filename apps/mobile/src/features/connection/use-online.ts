import { useEffect, useState } from 'react';
import { usePlatform } from '../../lib/platform-context.js';

/** 폰이 인터넷에 연결돼 있는지입니다. 알기 전에는 연결된 것으로 봅니다. */
export function useOnline(): boolean {
  const platform = usePlatform();
  const [online, setOnline] = useState(true);
  useEffect(() => platform.onNetworkChange(setOnline), [platform]);
  return online;
}
