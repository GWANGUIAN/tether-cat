/**
 * 로그에 남길 수 있는 값입니다. 메시지 본문, 키, 연결 코드, IP, 요청 주소는 넣지 않습니다.
 * 필드를 늘릴 때는 `docs/plan/architecture.md`의 "중계 서버가 볼 수 있는 것"을 확인합니다.
 */
export interface RelayLogEntry {
  event:
    | 'hub.started'
    | 'auth.rejected'
    | 'pc.registered'
    | 'pc.register_rejected'
    | 'device.connected'
    | 'device.disconnected'
    | 'device.registered'
    | 'device.revoked'
    | 'connection.rejected'
    | 'pairing.opened'
    | 'pairing.lookup'
    | 'push.registered'
    | 'push.unregistered'
    | 'push.sent'
    | 'release.downloaded'
    | 'release.rejected'
    | 'install.requested'
    | 'installer.downloaded';
  deviceId?: string;
  role?: string;
  reason?: string;
  /** 잠들기 전부터 유지된 연결 수 */
  connections?: number;
}

export function log(entry: RelayLogEntry): void {
  console.log(entry);
}
