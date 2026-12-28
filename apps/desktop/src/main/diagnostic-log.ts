import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_FILE_BYTES = 1024 * 1024;

export type LogFields = Record<string, string | number | boolean | undefined>;
export type WriteLog = (event: string, fields?: LogFields) => void;

/**
 * 문제를 찾기 위한 기록입니다. 종류와 식별자만 남기고 내용, 키, 원래 오류 문구는 넣지 않습니다.
 * 실수로 들어온 주소와 토큰은 한 번 더 가립니다.
 */
export class DiagnosticLog {
  readonly #file: string;

  constructor(readonly dir: string) {
    this.#file = join(dir, 'desktop.log');
    mkdirSync(dir, { recursive: true });
  }

  readonly write: WriteLog = (event, fields = {}) => {
    const details = Object.entries(fields)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => ` ${name}=${redact(String(value))}`)
      .join('');
    try {
      this.#rotate();
      appendFileSync(this.#file, `${new Date().toISOString()} ${event}${details}\n`);
    } catch (error) {
      // 디스크가 가득 차도 앱은 계속 동작해야 합니다.
      console.error('log write failed', error);
    }
  };

  /** 오류의 문구에는 처리하던 내용이 들어 있을 수 있어 종류와 위치만 남깁니다. */
  readonly writeError = (event: string, error: unknown): void => {
    if (!(error instanceof Error)) {
      this.write(event, { error: typeof error });
      return;
    }
    const frames = error.stack?.split('\n').filter((line) => /^\s+at /.test(line)) ?? [];
    // 폴더 이름은 빼고 함수와 파일 이름만 남깁니다.
    const at = frames[0]
      ?.trim()
      .replace(/^at /, '')
      .replace(/\(?(?:file:\/\/|[a-z]:|\/).*[\\/]/i, '')
      .replace(')', '');
    this.write(event, { error: error.name, at });
  };

  readRecent(limit: number): string[] {
    try {
      return readFileSync(this.#file, 'utf8').trimEnd().split('\n').slice(-limit);
    } catch {
      // 아직 기록이 없습니다.
      return [];
    }
  }

  #rotate(): void {
    const size = statSync(this.#file, { throwIfNoEntry: false })?.size ?? 0;
    if (size > MAX_FILE_BYTES) renameSync(this.#file, join(this.dir, 'desktop.old.log'));
  }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function redact(value: string): string {
  return value
    .replaceAll(/\b(https?|wss?):\/\/\S+/gi, '[주소]')
    .replaceAll(/[\w+/=~-]{24,}/g, (match) => (UUID.test(match) ? match : '[가림]'))
    .replaceAll(/\s+/g, ' ');
}
