import { bytesToHex, type DeviceIdentity, hexBytes, type PairedPc } from '@tethercat/link';
import { z } from 'zod';

/** 폰이 PC에 다시 접속할 때 필요한 모든 값입니다. 비밀 키가 있어 `SecretVault`에만 저장합니다. */
export interface PairingRecord {
  relayUrl: string;
  identity: DeviceIdentity;
  pc: PairedPc;
}

/** 연결한 PC와, 그 PC의 대화를 둔 저장소의 이름입니다. */
export interface SavedPc extends PairingRecord {
  store: string;
}

/** 폰에 연결한 모든 PC입니다. 연결한 순서대로 있습니다. */
export interface PairingBook {
  pcs: readonly SavedPc[];
  /** 마지막으로 보던 PC의 `deviceId`입니다. */
  selected: string;
}

/** PC를 한 대만 연결하던 버전이 쓰던 저장소입니다. 이름을 그대로 써서 대화를 옮기지 않고 잇습니다. */
export const FIRST_STORE = 'tethercat';

const keyPairSchema = z.object({ publicKey: hexBytes(32), secretKey: hexBytes(32) });

const recordSchema = z.object({
  relayUrl: z.string(),
  identity: z.object({
    deviceId: z.uuid(),
    name: z.string(),
    linkKeys: keyPairSchema,
    signingKeys: keyPairSchema,
  }),
  pc: z.object({ deviceId: z.uuid(), name: z.string(), linkPublicKey: hexBytes(32) }),
});

const bookSchema = z.discriminatedUnion('version', [
  /** PC를 한 대만 연결하던 형식입니다. */
  recordSchema.extend({ version: z.literal(1) }),
  z.object({
    version: z.literal(2),
    selected: z.uuid(),
    pcs: z.array(recordSchema.extend({ store: z.string().min(1) })).min(1),
  }),
]);

export function encodePairingBook({ pcs, selected }: PairingBook): string {
  return JSON.stringify({ version: 2, selected, pcs }, (_key, value: unknown) =>
    value instanceof Uint8Array ? bytesToHex(value) : value,
  );
}

/** 형식이 틀리면 `undefined`입니다. 오류에 비밀 키가 섞이지 않도록 이유를 넘기지 않습니다. */
export function decodePairingBook(text: string): PairingBook | undefined {
  try {
    const book = bookSchema.safeParse(JSON.parse(text)).data;
    if (book?.version === 1) {
      const { relayUrl, identity, pc } = book;
      return { pcs: [{ relayUrl, identity, pc, store: FIRST_STORE }], selected: pc.deviceId };
    }
    return book && { pcs: book.pcs, selected: book.selected };
  } catch {
    // JSON이 아닙니다.
    return undefined;
  }
}
