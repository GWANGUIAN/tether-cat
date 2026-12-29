import type { DatabaseSync } from 'node:sqlite';
import {
  MAX_SCHEDULE_RUNS,
  type Schedule,
  type ScheduleStore,
  type StoredScheduleRun,
} from '@tethercat/core';
import { scheduleInputSchema, scheduleRunSchema } from '@tethercat/protocol';
import { z } from 'zod';
import { transaction } from './database.js';
import { all, flag, json } from './rows.js';

const scheduleRow = z
  .object({
    body: json.pipe(scheduleInputSchema),
    enabled: flag,
    next_run_at: z.int().nullable(),
    failures: z.int(),
    stopped: flag,
    room_id: z.string().nullable(),
    created_at: z.int(),
  })
  .transform((row): Schedule => ({
    ...row.body,
    enabled: row.enabled,
    ...(row.next_run_at !== null && { nextRunAt: row.next_run_at }),
    failures: row.failures,
    stopped: row.stopped,
    ...(row.room_id !== null && { roomId: row.room_id }),
    createdAt: row.created_at,
  }));

const runRow = z
  .object({
    id: z.string(),
    schedule_id: z.string(),
    due_at: z.int(),
    status: scheduleRunSchema.shape.status,
    manual: flag,
    message: z.string().nullable(),
    room_id: z.string().nullable(),
  })
  .transform((row): StoredScheduleRun => ({
    id: row.id,
    scheduleId: row.schedule_id,
    dueAt: row.due_at,
    status: row.status,
    manual: row.manual,
    ...(row.message !== null && { message: row.message }),
    ...(row.room_id !== null && { roomId: row.room_id }),
  }));

export function createScheduleStore(db: DatabaseSync): ScheduleStore {
  const sql = {
    list: db.prepare('SELECT * FROM schedules ORDER BY created_at, rowid'),
    get: db.prepare('SELECT * FROM schedules WHERE id = ?'),
    // REPLACE는 지웠다가 다시 넣어 실행 기록까지 지우므로 쓰지 않습니다.
    save: db.prepare(
      `INSERT INTO schedules
         (id, body, enabled, next_run_at, failures, stopped, room_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET body = excluded.body, enabled = excluded.enabled,
         next_run_at = excluded.next_run_at, failures = excluded.failures,
         stopped = excluded.stopped, room_id = excluded.room_id`,
    ),
    delete: db.prepare('DELETE FROM schedules WHERE id = ?'),
    advance: db.prepare('UPDATE schedules SET next_run_at = ? WHERE id = ?'),
    addRun: db.prepare(
      `INSERT INTO schedule_runs (id, schedule_id, due_at, status, manual, message, room_id)
       VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (schedule_id, due_at) DO NOTHING`,
    ),
    trimRuns: db.prepare(
      `DELETE FROM schedule_runs WHERE schedule_id = ?1 AND rowid NOT IN (
         SELECT rowid FROM schedule_runs WHERE schedule_id = ?1 ORDER BY rowid DESC LIMIT ?2
       )`,
    ),
    updateRun: db.prepare(
      `UPDATE schedule_runs SET status = coalesce(?, status), message = coalesce(?, message),
         room_id = coalesce(?, room_id) WHERE id = ?`,
    ),
    runs: db.prepare(
      'SELECT * FROM schedule_runs WHERE schedule_id = ? ORDER BY rowid DESC LIMIT ?',
    ),
    openRuns: db.prepare("SELECT * FROM schedule_runs WHERE status = 'running' ORDER BY rowid"),
  };

  return {
    list: () => all(sql.list.all(), scheduleRow),
    get: (id) => all(sql.get.all(id), scheduleRow)[0],
    save: ({ enabled, nextRunAt, failures, stopped, roomId, createdAt, ...input }) => {
      sql.save.run(
        input.id,
        JSON.stringify(input),
        Number(enabled),
        nextRunAt ?? null,
        failures,
        Number(stopped),
        roomId ?? null,
        createdAt,
      );
    },
    delete: (id) => void sql.delete.run(id),
    claim: ({ id, scheduleId, dueAt, status, manual, message, roomId }, nextRunAt) =>
      transaction(db, () => {
        if (sql.advance.run(nextRunAt ?? null, scheduleId).changes === 0) return false;
        const { changes } = sql.addRun.run(
          id,
          scheduleId,
          dueAt,
          status,
          Number(manual),
          message ?? null,
          roomId ?? null,
        );
        if (changes === 0) return false;
        sql.trimRuns.run(scheduleId, MAX_SCHEDULE_RUNS);
        return true;
      }),
    updateRun: (id, { status, message, roomId }) => {
      sql.updateRun.run(status ?? null, message ?? null, roomId ?? null, id);
    },
    runs: (scheduleId, limit) => all(sql.runs.all(scheduleId, limit), runRow),
    openRuns: () => all(sql.openRuns.all(), runRow),
  };
}
