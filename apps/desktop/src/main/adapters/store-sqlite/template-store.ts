import type { DatabaseSync } from 'node:sqlite';
import type { TemplateStore } from '@tethercat/core';
import { templateSchema } from '@tethercat/protocol';
import { z } from 'zod';
import { all, json } from './rows.js';

const templateRow = z.object({ body: json.pipe(templateSchema) }).transform(({ body }) => body);

export function createTemplateStore(db: DatabaseSync): TemplateStore {
  const list = db.prepare('SELECT body FROM templates ORDER BY rowid');
  const save = db.prepare(
    `INSERT INTO templates (id, body) VALUES (?, ?)
     ON CONFLICT (id) DO UPDATE SET body = excluded.body`,
  );
  const remove = db.prepare('DELETE FROM templates WHERE id = ?');
  return {
    list: () => all(list.all(), templateRow),
    save: (template) => void save.run(template.id, JSON.stringify(template)),
    delete: (id) => void remove.run(id),
  };
}
