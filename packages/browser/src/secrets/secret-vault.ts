const MASK = '[비공개]';

/** 폰에서 받은 값을 작업이 끝날 때까지 메모리에만 두고, 밖으로 나가는 글에서 지웁니다. */
export class SecretVault {
  readonly #values = new Set<string>();

  /** 너무 짧은 값은 다른 글까지 망가뜨리므로 칸 단위 가림에만 맡깁니다. */
  add(value: string): void {
    if (value.trim().length >= 4) this.#values.add(value).add(value.trim());
  }

  get values(): string[] {
    return [...this.#values];
  }

  /** 주소와 JSON에 바꿔 적힌 값도 지웁니다. */
  redact(text: string): string {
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
  }
}
