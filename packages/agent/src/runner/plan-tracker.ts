import type { PlanItem } from '@tethercat/protocol';
import { z } from 'zod';
import { TASK_CREATE, TASK_UPDATE } from './builtin-tools.js';

const createInput = z.object({ subject: z.string() });
const createResult = z.object({ task: z.object({ id: z.string() }) });
const updateInput = z.object({
  taskId: z.string(),
  subject: z.string().optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'deleted']).optional(),
});

/** SDK의 할 일 도구 호출을 모아 할 일 목록으로 바꿉니다. */
export class PlanTracker {
  readonly #calls = new Map<string, { name: string; input: unknown }>();
  readonly #items = new Map<string, PlanItem>();

  /** 할 일 도구면 기억하고 `true`를 돌려줍니다. */
  started(callId: string, name: string, input: unknown): boolean {
    if (name !== TASK_CREATE && name !== TASK_UPDATE) return false;
    this.#calls.set(callId, { name, input });
    return true;
  }

  /** 할 일 도구가 아니면 `undefined`, 맞으면 바뀐 목록이나 `unchanged`입니다. */
  finished(
    callId: string,
    isError: boolean,
    output: unknown,
  ): PlanItem[] | 'unchanged' | undefined {
    const call = this.#calls.get(callId);
    if (!call) return undefined;
    this.#calls.delete(callId);
    const isChanged =
      !isError &&
      (call.name === TASK_CREATE ? this.#create(call.input, output) : this.#update(call.input));
    return isChanged ? [...this.#items.values()] : 'unchanged';
  }

  #create(input: unknown, output: unknown): boolean {
    const created = createInput.safeParse(input);
    const result = createResult.safeParse(output);
    if (!created.success || !result.success) return false;
    this.#items.set(result.data.task.id, { text: created.data.subject, status: 'pending' });
    return true;
  }

  #update(input: unknown): boolean {
    const update = updateInput.safeParse(input);
    if (!update.success) return false;
    const { taskId, subject, status } = update.data;
    if (status === 'deleted') return this.#items.delete(taskId);
    const item = this.#items.get(taskId);
    // 이전 실행에서 만든 할 일은 이름을 알 수 없어 보여 주지 않습니다.
    if (!item) return false;
    this.#items.set(taskId, { text: subject ?? item.text, status: status ?? item.status });
    return true;
  }
}
