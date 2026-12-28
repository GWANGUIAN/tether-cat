import type { MyInfoItem } from '@tethercat/protocol';
import type { ElementHandle, Frame, Page } from 'playwright-core';
import type { SecretVault } from '../secrets/secret-vault.js';

/** 한 번이라도 민감했던 칸에 붙입니다. `비밀번호 보기`로 종류가 바뀌어도 계속 가립니다. */
const MARK = 'data-tethercat-private';
/** 사용자가 폰에서 값을 넣은 칸입니다. */
const FROM_USER = 'data-tethercat-from-user';
/** 등록한 내 정보가 든 칸이며, 값은 항목입니다. 승인 카드에 값 대신 항목 이름을 보여 줍니다. */
const MY_INFO = 'data-tethercat-my-info';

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
        if (!vault.isEmpty) await markCopies(frame, vault);
      } catch (error) {
        // 그사이 사라진 프레임은 화면에도 없습니다.
        if (!frame.isDetached()) throw error;
      }
    }),
  );
}

/** 폰에서 받은 값이나 내 정보가 옮겨 적힌 다른 칸입니다. 받은 값을 페이지에 넘기지 않고 여기서 비교합니다. */
async function markCopies(frame: Frame, vault: SecretVault): Promise<void> {
  const inputs = frame.locator('input, textarea');
  const values = await inputs.evaluateAll((elements) =>
    elements.map((element) => ('value' in element ? String(element.value) : '')),
  );
  const copies = values.flatMap((value, index) => {
    const item = value === '' ? undefined : vault.myInfoIn(value);
    return item !== undefined || vault.redact(value) !== value ? [{ index, item }] : [];
  });
  if (copies.length === 0) return;
  await inputs.evaluateAll(
    (elements, { found, mark, myInfo }) => {
      for (const { index, item } of found) {
        elements[index]?.setAttribute(mark, '');
        if (item !== undefined) elements[index]?.setAttribute(myInfo, item);
      }
    },
    { found: copies, mark: MARK, myInfo: MY_INFO },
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

/** 값을 넣기 전에 표시해, 넣는 순간부터 가려지게 합니다. */
export const markMyInfo = (element: ElementHandle, item: MyInfoItem): Promise<void> =>
  element.evaluate(
    (node, marks) => {
      if (!(node instanceof Element)) return;
      node.setAttribute(marks.mark, '');
      node.setAttribute(marks.myInfo, marks.item);
    },
    { mark: MARK, myInfo: MY_INFO, item },
  );

/** 에이전트가 다른 글로 바꾸는 칸입니다. 더는 내 정보가 아니므로 가리지 않습니다. */
export const unmarkMyInfo = (element: ElementHandle): Promise<void> =>
  element.evaluate(
    (node, marks) => {
      if (!(node instanceof Element) || !node.hasAttribute(marks.myInfo)) return;
      node.removeAttribute(marks.mark);
      node.removeAttribute(marks.myInfo);
    },
    { mark: MARK, myInfo: MY_INFO },
  );

/** 화면 전체에서 내 정보가 든 칸의 항목입니다. 페이지가 바꿀 수 있는 값이라 그대로 믿지 않습니다. */
export async function markedMyInfo(page: Page): Promise<string[]> {
  const found = await Promise.all(
    page.frames().map((frame) =>
      frame
        .locator(`[${MY_INFO}]`)
        .evaluateAll(
          (elements, name) => elements.map((element) => element.getAttribute(name) ?? ''),
          MY_INFO,
        )
        .catch(() => []),
    ),
  );
  return found.flat();
}

/** 캡처에서 덮을 칸입니다. */
export const sensitiveLocators = (page: Page, vault: SecretVault) =>
  page
    .frames()
    .flatMap((frame) => [
      frame.locator(`input[type=password], [${MARK}]`),
      ...vault.shownTexts.map((text) => frame.getByText(text)),
    ]);

export const MARKS = { private: MARK, fromUser: FROM_USER, myInfo: MY_INFO };
