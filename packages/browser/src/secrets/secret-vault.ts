import { findMyInfo, myInfoPatterns, redactMyInfo } from '@tethercat/core';
import {
  MY_INFO_ITEMS,
  type MyInfoItem,
  type MyInfoValues,
  splitKoreanPhone,
} from '@tethercat/protocol';
import { t } from '../messages/index.js';

const MASK = t('secrets.hidden');

/**
 * 폰에서 받은 로그인 값과 등록한 내 정보를 메모리에만 두고, 밖으로 나가는 글과 그림에서 지웁니다.
 * 작업이 끝나면 버립니다.
 */
export class SecretVault {
  readonly #values = new Set<string>();
  #registered: MyInfoValues = {};
  /** 이번 작업에서 페이지에 넣은 값입니다. 도중에 지우거나 바꿔도 화면에는 남아 있어 계속 가립니다. */
  #filled: MyInfoValues = {};

  /** 너무 짧은 값은 다른 글까지 망가뜨리므로 칸 단위 가림에만 맡깁니다. */
  add(value: string): void {
    if (value.trim().length >= 4) this.#values.add(value).add(value.trim());
  }

  get values(): string[] {
    return [...this.#values];
  }

  setRegistered(values: MyInfoValues): void {
    this.#registered = values;
  }

  addFilled(item: MyInfoItem, value: string): void {
    this.#filled = { ...this.#filled, [item]: value };
  }

  /** 이번 작업에서 넣은 내 정보가 들어 있습니다. */
  hasFilled(text: string): boolean {
    return findMyInfo(this.#filled, text).length > 0;
  }

  /** 칸의 값에 들어 있는 내 정보입니다. 넣은 값이면 나눠 적은 한 부분이어도 찾습니다. */
  myInfoIn(fieldValue: string): MyInfoItem | undefined {
    const [item] = [
      ...findMyInfo(this.#registered, fieldValue),
      ...findMyInfo(this.#filled, fieldValue),
    ];
    if (item) return item;
    const { phone = '', birthDate = '' } = this.#filled;
    const [, middle, last] = splitKoreanPhone(phone) ?? [];
    if (middle !== undefined && last !== undefined) {
      if ([middle, last, `${middle}${last}`].includes(fieldValue)) return 'phone';
    }
    return birthDate !== '' && fieldValue === birthDate.slice(0, 4) ? 'birthDate' : undefined;
  }

  /** 캡처에서 덮을 글입니다. */
  get shownTexts(): (string | RegExp)[] {
    const patterns = [this.#registered, this.#filled].flatMap(myInfoPatterns);
    return [...this.values, ...patterns.map(({ pattern }) => pattern)];
  }

  get isEmpty(): boolean {
    return (
      this.#values.size === 0 &&
      MY_INFO_ITEMS.every(
        (item) => this.#registered[item] === undefined && this.#filled[item] === undefined,
      )
    );
  }

  /** 주소와 JSON에 바꿔 적힌 값도 지웁니다. */
  redact(text: string): string {
    const redacted = this.#redactSecrets(text);
    return redactMyInfo(this.#filled, redactMyInfo(this.#registered, redacted));
  }

  #redactSecrets(text: string): string {
    const forms = this.values.flatMap((value) => [
      value,
      encodeURIComponent(value),
      encodeURI(value),
      new URLSearchParams([['', value]]).toString().slice(1),
      JSON.stringify(value).slice(1, -1),
      value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
      // 화면을 읽으면 이어진 공백이 하나로 줄어듭니다.
      value.replace(/\s+/g, ' '),
    ]);
    const unique = [...new Set(forms)].toSorted((a, b) => b.length - a.length);
    if (unique.length === 0) return text;
    const pattern = unique.map((form) => form.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')).join('|');
    return text.replace(new RegExp(pattern, 'gi'), MASK);
  }

  clear(): void {
    this.#values.clear();
    this.#registered = {};
    this.#filled = {};
  }
}
