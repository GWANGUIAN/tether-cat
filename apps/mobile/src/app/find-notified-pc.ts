import type { Pc } from '../features/pcs/index.js';

/**
 * PC의 ID가 없는 알림을 어느 PC가 보냈는지 PC마다 물어 찾습니다. 끊긴 PC는 이어지면 묻습니다. 모두
 * 모른다고 하면 `undefined`로 부릅니다. 돌려받은 함수로 그만 찾습니다.
 */
export function findNotifiedPc(
  pcs: readonly Pc[],
  ref: string,
  onFound: (pc: Pc | undefined) => void,
): () => void {
  const asked = new Set<string>();
  const without = new Set<string>();
  const stops: (() => void)[] = [];
  let isDone = false;
  const stop = () => {
    isDone = true;
    for (const unsubscribe of stops) unsubscribe();
  };
  const finish = (pc: Pc | undefined) => {
    if (isDone) return;
    stop();
    onFound(pc);
  };
  for (const pc of pcs) {
    const ask = () => {
      if (isDone || asked.has(pc.id) || !pc.client.getState().synced) return;
      asked.add(pc.id);
      pc.client.findNotificationRoom(ref).then(
        () => finish(pc),
        () => {
          // 묻는 중에 끊긴 것이면 다시 이어졌을 때 새로 묻습니다.
          if (!pc.client.getState().synced) {
            asked.delete(pc.id);
            return;
          }
          without.add(pc.id);
          if (without.size === pcs.length) finish(undefined);
        },
      );
    };
    stops.push(pc.client.subscribe(ask));
    ask();
  }
  return stop;
}
