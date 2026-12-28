import type { ElementHandle, Frame, Page } from 'playwright-core';
import type { SecretVault } from '../secrets/secret-vault.js';

/** 한 번이라도 민감했던 칸에 붙입니다. `비밀번호 보기`로 종류가 바뀌어도 계속 가립니다. */
const MARK = 'data-tethercat-private';
/** 사용자가 폰에서 값을 넣은 칸입니다. */
const FROM_USER = 'data-tethercat-from-user';

/** 페이지 안에서 실행하므로 바깥의 값을 쓰지 않습니다. */
function markFields(root: Document | Element, marks: { mark: string }): number {
  const pattern =
    /passw|passcode|pwd|\botp\b|one-?time|(auth|verif|security|인증)[\s_-]?(code|num|번호|코드)|\b(cvc|cvv|csc|pin|ssn)\b|card[\s_-]?(num|no\b)|비밀 ?번호|카드 ?번호|주민|보안 ?코드/i;
  const visit = (node: Document | Element | ShadowRoot): number => {
    let count = 0;
    for (const element of node.querySelectorAll('*')) {
      if (element.shadowRoot) count += visit(element.shadowRoot);
      if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
        continue;
      }
      const label = Array.from(element.labels ?? [], (item) => item.textContent).join(' ');
      const about = [
        element.name,
        element.id,
        label,
        element.placeholder,
        element.getAttribute('aria-label'),
      ].join(' ');
      const isSensitive =
        element.type === 'password' ||
        /\b(one-time-code|cc-\w+|(current|new)-password)\b/.test(element.autocomplete) ||
        pattern.test(about);
      if (isSensitive) element.setAttribute(marks.mark, '');
      if (element.hasAttribute(marks.mark)) count++;
    }
    return count;
  };
  return visit(root);
}

/** 화면을 읽거나 찍기 전에 모든 프레임의 민감한 칸을 표시합니다. */
export async function markSensitiveFields(page: Page, vault: SecretVault): Promise<void> {
  await Promise.all(
    page.frames().map(async (frame) => {
      try {
        const document = await frame.evaluateHandle(() => globalThis.document);
        await document.evaluate(markFields, { mark: MARK });
        if (vault.values.length > 0) await markCopies(frame, vault);
      } catch (error) {
        // 그사이 사라진 프레임은 화면에도 없습니다.
        if (!frame.isDetached()) throw error;
      }
    }),
  );
}

/** 폰에서 받은 값이 옮겨 적힌 다른 칸입니다. 받은 값을 페이지에 넘기지 않고 여기서 비교합니다. */
async function markCopies(frame: Frame, vault: SecretVault): Promise<void> {
  const inputs = frame.locator('input, textarea');
  const values = await inputs.evaluateAll((elements) =>
    elements.map((element) => ('value' in element ? String(element.value) : '')),
  );
  const copies = values.flatMap((value, index) => (vault.redact(value) === value ? [] : [index]));
  if (copies.length === 0) return;
  await inputs.evaluateAll(
    (elements, { indexes, mark }) => {
      for (const index of indexes) elements[index]?.setAttribute(mark, '');
    },
    { indexes: copies, mark: MARK },
  );
}

export const isMarked = (element: ElementHandle): Promise<boolean> =>
  element.evaluate(
    (node, mark) =>
      !(node instanceof Element) ||
      node.hasAttribute(mark) ||
      (node instanceof HTMLInputElement && node.type === 'password'),
    MARK,
  );

export const markFromUser = (element: ElementHandle): Promise<void> =>
  element.evaluate(
    (node, marks) => {
      if (node instanceof Element) for (const mark of marks) node.setAttribute(mark, '');
    },
    [MARK, FROM_USER],
  );

/** 캡처에서 덮을 칸입니다. */
export const sensitiveLocators = (page: Page, vault: SecretVault) =>
  page
    .frames()
    .flatMap((frame) => [
      frame.locator(`input[type=password], [${MARK}]`),
      ...vault.values.map((value) => frame.getByText(value)),
    ]);

export const MARKS = { private: MARK, fromUser: FROM_USER };
