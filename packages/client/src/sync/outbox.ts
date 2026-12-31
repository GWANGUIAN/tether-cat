import { tr } from '@tethercat/i18n';
import {
  type AppError,
  AppErrorException,
  createAppError,
  type FileRef,
  fileRefSchema,
  roomOptionsSchema,
} from '@tethercat/protocol';
import { z } from 'zod';
import type { LocalStore, StoredMessage, UploadFile } from '../storage/local-store.js';
import { Observable } from './observable.js';

export interface OutboxMessage extends StoredMessage {
  /**
   * `uploading`은 첨부 파일을 먼저 보내는 중이라 아직 취소할 수 있습니다. `sent`는 PC가 받았고 대화에 나타나기 직전입니다. `expired`는 쓴 지 오래돼 사용자가 확인해야
   * 보냅니다.
   */
  status: 'queued' | 'uploading' | 'sending' | 'sent' | 'failed' | 'expired';
  /** `uploading`일 때 보낸 비율(0~1)입니다. */
  progress?: number;
  error?: AppError;
}

/** 이보다 오래된 메시지는 상황이 달라졌을 수 있어 저절로 보내지 않습니다. */
export const MESSAGE_EXPIRY_MS = 24 * 60 * 60_000;

const storedMessageSchema = z.object({
  id: z.uuid(),
  roomId: z.uuid(),
  text: z.string(),
  delivery: z.enum(['next', 'now']),
  createdAt: z.int(),
  newRoom: roomOptionsSchema.optional(),
  attachments: z.array(fileRefSchema).optional(),
});

export interface OutboxOptions {
  store: LocalStore;
  /** 첨부 파일을 보냅니다. 취소해서 멈췄으면 `false`입니다. 이미 보낸 부분은 다시 보내지 않습니다. */
  upload: (
    attachments: readonly FileRef[],
    options: { onProgress: (progress: number) => void; isCancelled: () => boolean },
  ) => Promise<boolean>;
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
      if (!parsed.success) return [];
      const { newRoom, attachments, ...message } = parsed.data;
      const status = this.#isExpired(message.createdAt) ? 'expired' : 'queued';
      return [
        {
          ...message,
          ...(newRoom && { newRoom }),
          ...(attachments && { attachments }),
          status,
        },
      ];
    });
    this.#messages.set([...messages, ...this.#messages.get()]);
  }

  /** 폰에 저장한 뒤에 끝납니다. */
  async add(
    input: Omit<StoredMessage, 'id' | 'createdAt'>,
    files: readonly UploadFile[] = [],
  ): Promise<void> {
    const { store, createId, now } = this.#options;
    const message: StoredMessage = { ...input, id: createId(), createdAt: now() };
    this.#messages.set([...this.#messages.get(), { ...message, status: 'queued' }]);
    try {
      await store.saveOutbox(message, files);
    } catch {
      this.#remove(message.id);
      throw new AppErrorException(
        createAppError(
          'INTERNAL',
          tr(
            '메시지를 폰에 저장하지 못했습니다. 저장 공간을 확인해 주세요.',
            'Couldn’t save the message on your phone. Check the free storage.',
          ),
        ),
      );
    }
    this.#sendRoom(message.roomId);
  }

  /** 실패했거나 오래된 메시지를 방의 맨 뒤에서 다시 보냅니다. */
  async retry(id: string): Promise<void> {
    const message = this.#find(id);
    if (message?.status === 'expired') {
      // 이미 실행했는지 모르므로 같은 ID로 보내 PC가 두 번 실행하지 않게 합니다.
      const { status: _, ...stored } = message;
      const renewed: StoredMessage = { ...stored, createdAt: this.#options.now() };
      await this.#options.store.saveOutbox(renewed);
      this.#messages.set([
        ...this.#messages.get().filter((other) => other.id !== id),
        { ...renewed, status: 'queued' },
      ]);
      this.#sendRoom(message.roomId);
    } else if (message?.status === 'failed') {
      // PC는 같은 ID의 실패를 기억하므로 새 ID로 보냅니다.
      const { roomId, text, delivery, newRoom, attachments } = message;
      await this.add({
        roomId,
        text,
        delivery,
        ...(newRoom && { newRoom }),
        ...(attachments && { attachments }),
      });
      await this.discard(id);
    }
  }

  /**
   * 보내지 않고 지웁니다. 첨부 파일을 보내는 중이면 멈추고, 메시지를 이미 보냈으면 지우지 않고
   * `false`를 돌려줍니다.
   */
  async discard(id: string): Promise<boolean> {
    const message = this.#find(id);
    if (!message || message.status === 'sending' || message.status === 'sent') return false;
    this.#remove(id);
    await this.#options.store.deleteOutbox(id);
    return true;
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
    if (!this.#find(id)) return;
    this.#remove(id);
    // 지우지 못해도 같은 ID로 다시 보낼 뿐이라 PC에서 두 번 실행되지 않습니다.
    this.#options.store.deleteOutbox(id).catch(() => {});
  }

  #find(id: string): OutboxMessage | undefined {
    return this.#messages.get().find((message) => message.id === id);
  }

  #isExpired(createdAt: number): boolean {
    return this.#options.now() - createdAt > MESSAGE_EXPIRY_MS;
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
      const { status: _, error: __, progress: ___, ...stored } = message;
      const { id, attachments = [] } = stored;
      if (this.#isExpired(stored.createdAt)) {
        this.#update(id, { status: 'expired' });
        continue;
      }
      try {
        if (attachments.length > 0) {
          this.#update(id, { status: 'uploading', progress: 0 });
          const isUploaded = await this.#options.upload(attachments, {
            onProgress: (progress) => this.#update(id, { progress }),
            isCancelled: () => !this.#find(id),
          });
          if (!isUploaded || !this.#find(id)) continue;
        }
        this.#update(id, { status: 'sending' });
        await this.#options.send(stored);
        this.#update(id, { status: 'sent' });
        await this.#options.store.deleteOutbox(id).catch(() => {});
      } catch (error) {
        const appError =
          error instanceof AppErrorException
            ? error.appError
            : createAppError(
                'INTERNAL',
                tr('메시지를 보내지 못했습니다.', 'Couldn’t send the message.'),
              );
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
