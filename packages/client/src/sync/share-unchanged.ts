import type { Snapshot } from '@tethercat/protocol';

/** 바뀌지 않은 부분은 이전 객체를 그대로 써서, 화면이 달라진 항목만 다시 그리게 합니다. */
export function shareUnchanged(previous: Snapshot | undefined, next: Snapshot): Snapshot {
  if (!previous) return next;
  const previousRooms = new Map(previous.rooms.map((room) => [room.id, room]));
  const rooms = next.rooms.map((room) => {
    const old = previousRooms.get(room.id);
    return old && isSame(old, room) ? old : room;
  });
  const isSameRooms =
    rooms.length === previous.rooms.length &&
    rooms.every((room, index) => room === previous.rooms[index]);
  const shared = { ...next, rooms: isSameRooms ? previous.rooms : rooms };
  return isSame(previous, shared) ? previous : shared;
}

/** 둘 다 같은 스키마로 읽은 값이라 필드의 순서가 같습니다. */
const isSame = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
