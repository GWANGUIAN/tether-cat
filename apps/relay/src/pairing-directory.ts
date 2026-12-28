import type { Env } from './env.js';

/** 서버 전체에 하나뿐인 `Pairing`입니다. */
export function pairingDirectory(env: Env) {
  return env.PAIRING.getByName('directory');
}
