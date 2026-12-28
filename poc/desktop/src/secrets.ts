const MASK = '[비공개]';

/** 폰에서 받은 값을 메모리에만 보관하고, 밖으로 나가는 모든 텍스트에서 제거한다. */
export class SecretVault {
  private values = new Set<string>();

  add(value: string) {
    // 너무 짧은 값은 일반 텍스트까지 훼손하므로 요소 단위 마스킹(browser.ts)에만 의존한다.
    if (value.trim().length < 4) return;
    for (const v of [value, value.trim()]) {
      this.values.add(v);
      this.values.add(encodeURIComponent(v));
      this.values.add(JSON.stringify(v).slice(1, -1));
    }
  }

  redact(text: string): string {
    let out = text;
    for (const v of [...this.values].sort((a, b) => b.length - a.length)) out = out.replaceAll(v, MASK);
    return out;
  }

  clear() {
    this.values.clear();
  }
}
