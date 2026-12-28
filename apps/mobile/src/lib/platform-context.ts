import { createContext, useContext } from 'react';
import type { Platform } from '../platform/index.js';

export const PlatformContext = createContext<Platform | null>(null);

export function usePlatform(): Platform {
  const platform = useContext(PlatformContext);
  if (!platform) throw new Error('PlatformContext 안에서만 쓸 수 있습니다.');
  return platform;
}
