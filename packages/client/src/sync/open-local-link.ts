import { LocalLink, type LocalPort } from '@tethercat/link';
import type { ClientLink, LinkEvents } from './open-phone-link.js';

/** 중계 서버를 거치지 않고 같은 PC의 앱과 잇는 연결을 만듭니다. */
export function openLocalLink(port: LocalPort, events: LinkEvents): ClientLink {
  const link = new LocalLink({ ...events, port });
  return {
    start: () => link.start(),
    stop: () => link.stop(),
    // 끊기는 구간이 없어 다시 이을 것도 없습니다.
    reconnectNow: () => {},
    request: (request, schema) => link.request(request, schema),
    readBlobChunk: (blobId, offset) => link.readBlobChunk(blobId, offset),
  };
}
