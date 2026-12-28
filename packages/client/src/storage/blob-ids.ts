/** 이벤트에 들어 있는 모든 파일의 ID입니다. 카드 안처럼 깊은 곳에 있는 것도 찾습니다. */
export function findBlobIds(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value !== 'object' || value === null) return found;
  for (const [key, child] of Object.entries(value)) {
    if (key === 'blobId' && typeof child === 'string') found.add(child);
    else findBlobIds(child, found);
  }
  return found;
}
