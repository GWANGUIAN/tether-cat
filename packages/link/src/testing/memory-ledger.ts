import type { RequestLedger, RequestOutcome } from '../connection/request-ledger.js';

/** 메모리에 기록합니다. 같은 인스턴스를 새 연결에 넘기면 앱을 다시 켠 상황을 재현합니다. */
export class MemoryRequestLedger implements RequestLedger {
  readonly entries = new Map<string, RequestOutcome | undefined>();

  async begin(key: string): ReturnType<RequestLedger['begin']> {
    if (!this.entries.has(key)) {
      this.entries.set(key, undefined);
      return { state: 'new' };
    }
    const outcome = this.entries.get(key);
    return outcome ? { state: 'finished', outcome } : { state: 'unfinished' };
  }

  async finish(key: string, outcome: RequestOutcome): Promise<void> {
    this.entries.set(key, outcome);
  }
}
