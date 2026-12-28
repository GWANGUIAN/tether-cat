import type { SecretVault } from '@tethercat/client';
import { type DBSchema, openDB } from 'idb';

interface Sealed {
  /** 꺼낼 수 없는 키입니다. 저장소를 읽어도 키의 값은 나오지 않습니다. */
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

interface Schema extends DBSchema {
  sealed: { key: string; value: Sealed };
}

const RECORD = 'pairing';
/** 연결한 적이 있다는 표시입니다. 비밀 값이 아닙니다. */
const MARKER = 'paired';

/**
 * 연결 정보를 WebCrypto 키로 암호화해 IndexedDB에 둡니다. 저장된 파일에서 평문을 읽을 수 없게 하는
 * 것이며, 이 웹 앱에서 실행되는 코드까지 막지는 못합니다.
 */
export function createKeyVault(name = 'tethercat-vault'): SecretVault {
  const withDb = async <T>(use: (db: Awaited<ReturnType<typeof open>>) => Promise<T>) => {
    const db = await open(name);
    try {
      return await use(db);
    } finally {
      db.close();
    }
  };
  return {
    read: async () => {
      const sealed = await withDb((db) => db.get('sealed', RECORD));
      if (!sealed) {
        // 저장 공간의 일부만 지워진 경우입니다. 처음 연 것과 구분해 다시 연결하도록 안내합니다.
        if (localStorage.getItem(MARKER) !== null) throw new Error('저장된 연결 정보가 없습니다.');
        return undefined;
      }
      const { key, iv, data } = sealed;
      return new TextDecoder().decode(
        await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data),
      );
    },
    write: async (value) => {
      const algorithm = { name: 'AES-GCM', length: 256 };
      const key = await crypto.subtle.generateKey(algorithm, false, ['encrypt', 'decrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        new TextEncoder().encode(value),
      );
      await withDb((db) => db.put('sealed', { key, iv, data }, RECORD));
      localStorage.setItem(MARKER, '1');
      // 허용하지 않아도 쓸 수 있습니다. 지워지면 PC와 다시 연결합니다.
      await navigator.storage.persist().catch(() => false);
    },
    delete: async () => {
      await withDb((db) => db.delete('sealed', RECORD));
      localStorage.removeItem(MARKER);
    },
  };
}

const open = (name: string) =>
  openDB<Schema>(name, 1, { upgrade: (db) => void db.createObjectStore('sealed') });
