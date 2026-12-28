/** 폰이 방마다 어디까지 받았는지 기억하고 빠진 이벤트를 찾아냅니다. */
export class RoomCursors {
  readonly #cursors: Map<string, number>;

  constructor(initial: Readonly<Record<string, number>>) {
    this.#cursors = new Map(Object.entries(initial));
  }

  /** `sync.start`에 넣을 값입니다. */
  toRecord(): Record<string, number> {
    return Object.fromEntries(this.#cursors);
  }

  /** 처음 보는 방은 방금 만들어진 것이므로 1번부터 와야 합니다. */
  check(roomId: string, seq: number): 'next' | 'duplicate' | 'gap' {
    const expected = (this.#cursors.get(roomId) ?? 0) + 1;
    if (seq < expected) return 'duplicate';
    return seq === expected ? 'next' : 'gap';
  }

  advance(roomId: string, seq: number): void {
    this.#cursors.set(roomId, seq);
  }

  /**
   * 동기화를 시작할 때 PC의 방 목록에 맞춥니다. 처음 알게 된 방과, PC의 기록이 이전으로
   * 돌아가 폰이 앞서 있는 방은 PC의 마지막 순번부터 새로 시작하며 그 방들을 돌려줍니다.
   */
  align(rooms: readonly { id: string; lastSeq: number }[]): { roomId: string; seq: number }[] {
    const known = new Set(rooms.map((room) => room.id));
    for (const roomId of this.#cursors.keys()) {
      if (!known.has(roomId)) this.#cursors.delete(roomId);
    }
    const started = rooms
      .filter(({ id, lastSeq }) => (this.#cursors.get(id) ?? Infinity) > lastSeq)
      .map(({ id, lastSeq }) => ({ roomId: id, seq: lastSeq }));
    for (const { roomId, seq } of started) this.#cursors.set(roomId, seq);
    return started;
  }
}
