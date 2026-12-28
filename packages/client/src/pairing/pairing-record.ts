import { bytesToHex, type DeviceIdentity, hexBytes, type PairedPc } from '@tethercat/link';
import { z } from 'zod';

/** 폰이 PC에 다시 접속할 때 필요한 모든 값입니다. 비밀 키가 있어 `SecretVault`에만 저장합니다. */
export interface PairingRecord {
  relayUrl: string;
  identity: DeviceIdentity;
  pc: PairedPc;
}

const keyPairSchema = z.object({ publicKey: hexBytes(32), secretKey: hexBytes(32) });

const recordSchema = z.object({
  version: z.literal(1),
  relayUrl: z.string(),
  identity: z.object({
    deviceId: z.uuid(),
    name: z.string(),
    linkKeys: keyPairSchema,
    signingKeys: keyPairSchema,
  }),
  pc: z.object({ deviceId: z.uuid(), name: z.string(), linkPublicKey: hexBytes(32) }),
});

export function encodePairingRecord(record: PairingRecord): string {
  return JSON.stringify({ version: 1, ...record }, (_key, value: unknown) =>
    value instanceof Uint8Array ? bytesToHex(value) : value,
  );
}

/** 형식이 틀리면 `undefined`입니다. 오류에 비밀 키가 섞이지 않도록 이유를 넘기지 않습니다. */
export function decodePairingRecord(text: string): PairingRecord | undefined {
  try {
    const parsed = recordSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return undefined;
    const { relayUrl, identity, pc } = parsed.data;
    return { relayUrl, identity, pc };
  } catch {
    // JSON이 아닙니다.
    return undefined;
  }
}
