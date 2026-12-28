/** 바뀔 때마다 전체 상태를 다시 읽어 알립니다. 읽는 동안 또 바뀌면 한 번만 더 읽습니다. */
export class StatePublisher<T> {
  readonly #read: () => Promise<T>;
  readonly #publish: (state: T) => void;
  readonly #onError: (error: unknown) => void;
  #running = false;
  #dirty = false;
  #stopped = false;

  constructor(
    read: () => Promise<T>,
    publish: (state: T) => void,
    onError: (error: unknown) => void,
  ) {
    this.#read = read;
    this.#publish = publish;
    this.#onError = onError;
  }

  readonly changed = (): void => {
    this.#dirty = true;
    if (!this.#running) void this.#run();
  };

  stop(): void {
    this.#stopped = true;
  }

  async #run(): Promise<void> {
    this.#running = true;
    try {
      while (this.#dirty && !this.#stopped) {
        this.#dirty = false;
        const state = await this.#read();
        // 순서가 뒤바뀌지 않도록, 읽는 동안 바뀌었으면 이번 것은 보내지 않습니다.
        if (!this.#dirty && !this.#stopped) this.#publish(state);
      }
    } catch (error) {
      // 멈춘 뒤에는 DB가 닫혀 읽지 못하는 것이 당연합니다.
      if (!this.#stopped) this.#onError(error);
    } finally {
      this.#running = false;
    }
  }
}
