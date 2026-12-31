import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  MY_INFO_ITEMS,
  type MyInfo,
  type MyInfoItem,
  myInfoSchema,
  type MyInfoUse,
  type MyInfoValues,
} from '@tethercat/protocol';
import type { Clock } from '../ports/clock.js';
import { type SecretStore, SecretStoreError } from '../ports/secret-store.js';
import { findMyInfo } from './find-my-info.js';

const SECRET = 'my-info';
const MAX_USES = 50;
const MAX_SITES = 200;

const EMPTY: MyInfo = { enabled: true, values: {}, sites: [], uses: [] };

export interface MyInfoServiceOptions {
  secrets: SecretStore;
  clock: Clock;
  /** 저장된 값을 읽지 못했습니다. 진단 로그에 남깁니다. */
  onError: (error: unknown) => void;
}

/**
 * 등록한 내 정보를 이 PC에만 암호화해 보관합니다. 값은 이 객체와 웹 입력 도구, `get_my_info`의 결과
 * 말고는 어디에도 넘기지 않습니다. 사이트와 사용 기록도 개인적인 내용이라 함께 암호화합니다.
 */
export class MyInfoService {
  readonly #options: MyInfoServiceOptions;
  #loaded: Promise<MyInfo> | undefined;
  /** 읽고 고쳐 쓰는 일이 겹치지 않게 차례로 합니다. */
  #last: Promise<unknown> = Promise.resolve();

  constructor(options: MyInfoServiceOptions) {
    this.#options = options;
  }

  /** 폰의 내 정보 화면에 보낼 내용입니다. */
  async read(): Promise<MyInfo> {
    await this.#last.catch(() => {});
    return this.#load().catch((error: unknown) => {
      throw this.#toAppError(error);
    });
  }

  save(values: MyInfoValues): Promise<void> {
    return this.#change((info) => ({ ...info, values: { ...info.values, ...values } }));
  }

  /** 모두 지우면 허용한 사이트와 사용 기록까지 지웁니다. 읽을 수 없게 된 값도 이렇게 지웁니다. */
  delete(items: readonly MyInfoItem[]): Promise<void> {
    if (MY_INFO_ITEMS.every((item) => items.includes(item))) {
      return this.#enqueue(async () => {
        const enabled = await this.#load().then(
          (info) => info.enabled,
          () => true,
        );
        if (enabled) await this.#options.secrets.delete(SECRET);
        else await this.#write({ ...EMPTY, enabled });
        this.#loaded = Promise.resolve({ ...EMPTY, enabled });
      });
    }
    return this.#change((info) => ({
      ...info,
      values: Object.fromEntries(
        MY_INFO_ITEMS.flatMap((item) => {
          const value = info.values[item];
          return value === undefined || items.includes(item) ? [] : [[item, value]];
        }),
      ),
    }));
  }

  setEnabled(enabled: boolean): Promise<void> {
    return this.#change((info) => ({ ...info, enabled }));
  }

  allowSite(site: string): Promise<void> {
    return this.#change((info) => ({
      ...info,
      sites: [site, ...info.sites.filter((known) => known !== site)].slice(0, MAX_SITES),
    }));
  }

  forgetSite(site: string): Promise<void> {
    return this.#change((info) => ({
      ...info,
      sites: info.sites.filter((known) => known !== site),
    }));
  }

  recordUse(use: Omit<MyInfoUse, 'ts'>): Promise<void> {
    const ts = this.#options.clock.now();
    return this.#change((info) => ({
      ...info,
      uses: [{ ts, ...use }, ...info.uses].slice(0, MAX_USES),
    }));
  }

  /** 에이전트가 지금 쓸 수 있는 값입니다. 스위치를 끄면 비어 있습니다. */
  async usable(): Promise<MyInfoValues> {
    const { enabled, values } = await this.#loadOrEmpty();
    return enabled ? values : {};
  }

  /** 등록한 모든 값입니다. 가리거나 밖으로 나가는지 확인할 때만 씁니다. */
  async registered(): Promise<MyInfoValues> {
    return (await this.#loadOrEmpty()).values;
  }

  async isAllowedSite(site: string): Promise<boolean> {
    return (await this.#loadOrEmpty()).sites.includes(site);
  }

  /** 글에 들어 있는 항목입니다. 스위치를 꺼도 대화에 남은 값이 나갈 수 있어 계속 찾습니다. */
  async findIn(text: string): Promise<MyInfoItem[]> {
    return findMyInfo(await this.registered(), text);
  }

  /** 읽지 못하면 등록하지 않은 것으로 봅니다. 다른 작업까지 막지 않습니다. */
  async #loadOrEmpty(): Promise<MyInfo> {
    await this.#last.catch(() => {});
    return this.#load().catch((error: unknown) => {
      this.#options.onError(error);
      return EMPTY;
    });
  }

  #load(): Promise<MyInfo> {
    this.#loaded ??= this.#readStore().catch((error: unknown) => {
      // 다음에 다시 읽어 봅니다.
      this.#loaded = undefined;
      throw error;
    });
    return this.#loaded;
  }

  async #readStore(): Promise<MyInfo> {
    const saved = await this.#options.secrets.get(SECRET);
    if (saved === undefined) return EMPTY;
    let content: unknown;
    try {
      content = JSON.parse(saved);
    } catch {
      // 원래 오류의 글에는 저장한 내용이 들어 있을 수 있습니다.
      throw new SecretStoreError('unreadable');
    }
    const parsed = myInfoSchema.safeParse(content);
    if (!parsed.success) throw new SecretStoreError('unreadable');
    return parsed.data;
  }

  #change(change: (info: MyInfo) => MyInfo): Promise<void> {
    return this.#enqueue(async () => {
      const next = change(await this.#load());
      await this.#write(next);
      this.#loaded = Promise.resolve(next);
    });
  }

  #write(info: MyInfo): Promise<void> {
    return this.#options.secrets.set(SECRET, JSON.stringify(info));
  }

  #enqueue(work: () => Promise<void>): Promise<void> {
    const result = this.#last
      .catch(() => {})
      .then(work)
      .catch((error: unknown) => {
        throw this.#toAppError(error);
      });
    this.#last = result;
    return result;
  }

  #toAppError(error: unknown): unknown {
    if (!(error instanceof SecretStoreError)) return error;
    this.#options.onError(error);
    return new AppErrorException(
      createAppError(
        'INTERNAL',
        error.reason === 'unavailable'
          ? tr(
              '이 PC에서 암호화 저장을 쓸 수 없어 내 정보를 저장하지 않았습니다.',
              'Your info wasn’t saved because encrypted storage isn’t available on this PC.',
            )
          : tr(
              'PC에 저장한 내 정보를 열 수 없습니다. 모두 지우고 다시 등록해 주세요.',
              'The info saved on your PC can’t be opened. Delete it all and add it again.',
            ),
      ),
    );
  }
}
