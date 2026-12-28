import type { ElementHandle } from 'playwright-core';
import type { FieldHints } from './plan-fill.js';

/** 값을 어떤 형식으로 넣을지 정하는 데 필요한 것만 페이지에서 읽습니다. */
export const readHints = (element: ElementHandle): Promise<FieldHints> =>
  element.evaluate((node) => {
    const none = { type: '', maxLength: -1, placeholder: '', about: '', options: [] };
    if (!(node instanceof HTMLInputElement || node instanceof HTMLSelectElement)) return none;
    // 한국 사이트는 칸 바로 뒤에 `년`, `월`, `일`을 적는 일이 많습니다.
    const next = node.nextSibling?.textContent?.trim() ?? '';
    const about = [
      ...Array.from(node.labels ?? [], (label) => label.textContent),
      node.getAttribute('aria-label'),
      node.title,
      node.name,
      node.id,
      node.autocomplete,
      next.length <= 5 ? next : '',
    ]
      .map((text) => (text ?? '').replace(/\s+/g, ' ').trim())
      .filter((text) => text !== '')
      .join(' ')
      .slice(0, 500);
    if (node instanceof HTMLSelectElement) {
      const options = Array.from(node.options, ({ label, value }) => ({ label, value }));
      return { ...none, type: 'select', about, options: options.slice(0, 1_000) };
    }
    const { type, maxLength, placeholder } = node;
    return { ...none, type, maxLength, placeholder: placeholder.slice(0, 200), about };
  });
