import { type AppError, AppErrorException, createAppError } from '@tethercat/protocol';
import { z } from 'zod';
import type { LocalStore, StoredMessage } from '../storage/local-store.js';
import { Observable } from './observable.js';

export interface OutboxMessage extends StoredMessage {
  /** `sent`는 PC가 받았고 대화에 나타나기 직전입니다. */
  status: 'queued' | 'sending' | 'sent' | 'failed';
  error?: AppError;
}

const storedMessageSchema = z.object({
  id: z.uuid(),
  roomId: z.uuid(),
  text: z.string(),
  delivery: z.enum(['next', 'now']),
  createdAt: z.int(),
});

export interface OutboxOptions {
  store: LocalStore;
  /** PC가 메시지를 저장한 뒤에 끝납니다. 연결되지 않았으면 `PC_OFFLINE`을 던집니다. */
  send: (message: StoredMessage) => Promise<void>;
  createId: () => string;
  now: () => number;
}

/** 보낸 메시지를 폰에 먼저 저장하고, PC가 받을 때까지 방마다 순서대로 보냅니다. */
export class Outbox {
  readonly #options: OutboxOptions;
  readonly #messages = new Observable<readonly OutboxMessage[]>([]);
  readonly #sendingRooms = new Set<string>();
  #online = false;

  constructor(options: OutboxOptions) {
    this.#options = options;
  }

  readonly getMessages = (): readonly OutboxMessage[] => this.#messages.get();
  readonly subscribe = (listener: () => void): (() => void) => this.#messages.subscribe(listener);

  async load(): Promise<void> {
    const saved = await this.#options.store.readOutbox();
    const messages = saved.flatMap((value): OutboxMessage[] => {
      const parsed = storedMessageSchema.safeParse(value);
      return parsed.success ? [{ ...parsed.data, status: 'queued' }] : [];
    });
    this.#messages.set([...messages, ...this.#messages.get()]);
  }

  /** 폰에 저장한 뒤에 끝납니다. */
  async add(input: Pick<StoredMessage, 'roomId' | 'text' | 'delivery'>): Promise<void> {
    const { store, createId, now } = this.#options;
    const message: StoredMessage = { id: createId(), createdAt: now(), ...input };
    this.#messages.set([...this.#messages.get(), { ...message, status: 'queued' }]);
    try {
      await store.saveOutbox(message);
    } catch {
      this.#remove(message.id);
      throw new AppErrorException(
        createAppError('INTERNAL', '메시지를 폰에 저장하지 못했습니다. 저장 공간을 확인해 주세요.'),
      );
    }
    this.#sendRoom(message.roomId);
  }

  /** PC는 같은 ID의 실패를 기억하므로 새 ID로 다시 보냅니다. */
  async retry(id: string): Promise<void> {
    const failed = this.#messages.get().find((m) => m.id === id && m.status === 'failed');
    if (!failed) return;
    const { roomId, text, delivery } = failed;
    await this.add({ roomId, text, delivery });
    await this.discard(id);
  }

  async discard(id: string): Promise<void> {
    await this.#options.store.deleteOutbox(id);
    this.#remove(id);
  }

  setOnline(online: boolean): void {
    this.#online = online;
    if (!online) return;
    // 이벤트로 이미 대화에 나타난 메시지입니다.
    this.#messages.set(this.#messages.get().filter(({ status }) => status !== 'sent'));
    for (const roomId of new Set(this.#messages.get().map((m) => m.roomId))) this.#sendRoom(roomId);
  }

  /** 이 메시지가 대화에 나타났습니다. */
  confirm(id: string): void {
    const message = this.#messages.get().find((m) => m.id === id);
    if (!message) return;
    this.#remove(id);
    // 지우지 못해도 같은 ID로 다시 보낼 뿐이라 PC에서 두 번 실행되지 않습니다.
    this.#options.store.deleteOutbox(id).catch(() => {});
  }

  #sendRoom(roomId: string): void {
    if (this.#sendingRooms.has(roomId)) return;
    this.#sendingRooms.add(roomId);
    void this.#sendInOrder(roomId).then((interrupted) => {
      this.#sendingRooms.delete(roomId);
      // 마지막 확인이 끝난 뒤 여기까지 오는 사이에 더해진 메시지가 있을 수 있습니다.
      if (!interrupted && this.#nextOf(roomId)) this.#sendRoom(roomId);
    });
  }

  #nextOf(roomId: string): OutboxMessage | undefined {
    return this.#messages.get().find((m) => m.roomId === roomId && m.status === 'queued');
  }

  /** 끊겨서 멈췄으면 `true`입니다. 다시 연결되면 이어 보냅니다. */
  async #sendInOrder(roomId: string): Promise<boolean> {
    for (;;) {
      if (!this.#online) return true;
      const message = this.#nextOf(roomId);
      if (!message) return false;
      const { id, text, delivery, createdAt } = message;
      this.#update(id, { status: 'sending' });
      try {
        await this.#options.send({ id, roomId, text, delivery, createdAt });
        this.#update(id, { status: 'sent' });
        await this.#options.store.deleteOutbox(id).catch(() => {});
      } catch (error) {
        const appError =
          error instanceof AppErrorException
            ? error.appError
            : createAppError('INTERNAL', '메시지를 보내지 못했습니다.');
        if (appError.code !== 'PC_OFFLINE') {
          this.#update(id, { status: 'failed', error: appError });
          continue;
        }
        // 실행됐는지 알 수 없으므로 같은 ID로 남겨 두고, 다시 연결되면 보냅니다.
        this.#update(id, { status: 'queued' });
        return true;
      }
    }
  }

  #update(id: string, changes: Partial<OutboxMessage>): void {
    this.#messages.set(this.#messages.get().map((m) => (m.id === id ? { ...m, ...changes } : m)));
  }

  #remove(id: string): void {
    this.#messages.set(this.#messages.get().filter((m) => m.id !== id));
  }
}
