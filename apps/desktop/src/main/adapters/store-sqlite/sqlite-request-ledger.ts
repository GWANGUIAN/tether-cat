import type { DatabaseSync } from 'node:sqlite';
import type { RequestLedger } from '@tethercat/link';
import { responseSchema } from '@tethercat/protocol';
import { z } from 'zod';

const ledgerRow = z.object({ outcome: z.string().nullable() });

/** 폰의 요청을 실행했는지 DB에 기록합니다. 앱을 다시 켜도 같은 요청을 두 번 실행하지 않습니다. */
export function createSqliteRequestLedger(db: DatabaseSync): RequestLedger {
  const insert = db.prepare('INSERT INTO requests (key) VALUES (?) ON CONFLICT DO NOTHING');
  const select = db.prepare('SELECT outcome FROM requests WHERE key = ?');
  const update = db.prepare('UPDATE requests SET outcome = ? WHERE key = ?');

  return {
    begin: async (key) => {
      // 확인과 기록이 한 문장이라 그사이에 다른 요청이 끼어들 수 없습니다.
      if (insert.run(key).changes === 1) return { state: 'new' };
      const { outcome } = ledgerRow.parse(select.get(key));
      if (outcome === null) return { state: 'unfinished' };
      return {
        state: 'finished',
        outcome: responseSchema.shape.outcome.parse(JSON.parse(outcome)),
      };
    },
    finish: async (key, outcome) => {
      update.run(JSON.stringify(outcome), key);
    },
  };
}
