import { createContext, useContext } from 'react';
import type { PhoneLogins } from './phone-logins.js';

export const PhoneLoginsContext = createContext<PhoneLogins | null>(null);

export function usePhoneLogins(): PhoneLogins {
  const logins = useContext(PhoneLoginsContext);
  if (!logins) throw new Error('PhoneLoginsContext 안에서만 쓸 수 있습니다.');
  return logins;
}
