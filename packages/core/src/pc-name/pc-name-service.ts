import { AppErrorException, createAppError, MAX_PC_NAME_LENGTH } from '@tethercat/protocol';
import type { SettingsStore } from '../ports/store.js';
import { t } from '../messages/index.js';

/** 줄바꿈, 제어 문자, 글자의 방향을 바꾸는 문자입니다. 화면의 다른 글을 가리거나 뒤섞을 수 있습니다. */
const UNSAFE = /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u;

export interface PcNameServiceOptions {
  settings: SettingsStore;
  /** 이름을 정하지 않았을 때 쓰는 컴퓨터 이름입니다. */
  computerName: string;
  onChange: () => void;
}

/** 폰과 PC 앱에 보이는 이 PC의 이름입니다. 운영체제의 컴퓨터 이름은 바꾸지 않습니다. */
export class PcNameService {
  readonly computerName: string;
  readonly #options: PcNameServiceOptions;

  constructor(options: PcNameServiceOptions) {
    this.#options = options;
    this.computerName = options.computerName;
  }

  get(): string {
    return this.#options.settings.get().pcName ?? this.computerName;
  }

  /** 비우면 컴퓨터 이름으로 돌아갑니다. */
  rename(input: string): void {
    const name = input.trim();
    if (UNSAFE.test(name)) throw invalid(t('pc-name.names-cant-contain-line-breaks'));
    if (name.length > MAX_PC_NAME_LENGTH) {
      throw invalid(t('pc-name.names-can-be-up', { max: MAX_PC_NAME_LENGTH }));
    }
    this.#options.settings.update({ pcName: name === '' ? null : name });
    this.#options.onChange();
  }
}

const invalid = (message: string) =>
  new AppErrorException(createAppError('INVALID_INPUT', message));
