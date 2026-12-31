import { tr } from '@tethercat/protocol';
import type { ElementHandle, JSHandle } from 'playwright-core';
import type { Target, TargetForm } from '../policy/target.js';
import { browserError } from '../browser-error.js';
import { MARKS } from './sensitive-fields.js';

export interface FoundTarget {
  target: Target;
  /** 실제로 누르게 될 요소입니다. */
  element: ElementHandle;
}

type Description = { target: Target } | { problem: 'covered' | 'gone' | 'file_dialog' };

/** `purpose`가 `click`이면 화면에서 실제로 눌리는 요소를 찾아 설명합니다. */
export async function describeTarget(
  element: ElementHandle,
  purpose: 'click' | 'focus',
): Promise<FoundTarget> {
  if (purpose === 'click') await element.scrollIntoViewIfNeeded().catch(() => {});
  const result: JSHandle<{ description: Description; actor: Element | null }> =
    await element.evaluateHandle(inspect, {
      purpose,
      marks: MARKS,
      masked: tr('[가림]', '[masked]'),
    });
  const { description } = await result.evaluate(({ description: value }) => ({
    description: value,
  }));
  const actor: ElementHandle | null = (await result.getProperty('actor')).asElement();
  if ('problem' in description || !actor) {
    const problem = 'problem' in description ? description.problem : 'gone';
    throw browserError(
      problem === 'covered'
        ? '다른 요소에 가려져 있어 누르지 않았습니다. browser_read로 화면을 다시 확인하세요.'
        : '화면에서 사라졌거나 볼 수 없는 요소입니다. browser_read를 다시 호출하세요.',
    );
  }
  return { target: description.target, element: actor };
}

/** 페이지 안에서 실행하므로 바깥의 값이나 함수를 쓰지 않습니다. */
/* oxlint-disable unicorn/consistent-function-scoping */
function inspect(
  start: Node,
  {
    purpose,
    marks,
    masked,
  }: {
    purpose: 'click' | 'focus';
    marks: { private: string; fromUser: string; myInfo: string };
    masked: string;
  },
): { description: Description; actor: Element | null } {
  const MAX_TEXT = 2_000;
  const INTERACTIVE =
    'a[href], button, input, select, textarea, summary, label, option, iframe, frame, object, embed, canvas, [contenteditable=""], [contenteditable="true"], [onclick], [role=button], [role=link], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=checkbox], [role=radio], [role=switch], [role=combobox], [role=treeitem]';
  const PAYMENT =
    /\bcc-|card[\s_-]?(num|no\b|holder|exp)|\b(cvc|cvv|csc|iban)\b|카드 ?번호|계좌 ?번호|유효 ?기간/i;

  const clean = (text: string | null | undefined) =>
    (text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

  const parentOf = (node: Element): Element | null => {
    if (node.parentElement) return node.parentElement;
    const root = node.getRootNode();
    return root instanceof ShadowRoot ? root.host : null;
  };
  const closest = (node: Element | null, selector: string): Element | null => {
    for (let current = node; current; current = parentOf(current)) {
      if (current.matches(selector)) return current;
    }
    return null;
  };
  const contains = (outer: Element, inner: Element | null): boolean => {
    for (let current = inner; current; current = parentOf(current)) {
      if (current === outer) return true;
    }
    return false;
  };

  /** 화면에 보이는 글과 화면 읽기 프로그램이 읽는 글을 모두 모읍니다. 하나로 다른 하나를 숨기지 못합니다. */
  const nameOf = (element: Element): string => {
    const parts: string[] = [];
    const add = (text: string | null | undefined) => {
      const value = clean(text);
      if (value !== '' && !parts.some((part) => part.includes(value))) parts.push(value);
    };
    add(element instanceof HTMLElement ? element.innerText : element.textContent);
    add(element.getAttribute('aria-label'));
    const root = element.getRootNode();
    if (root instanceof Document || root instanceof ShadowRoot) {
      for (const id of (element.getAttribute('aria-labelledby') ?? '').split(/\s+/)) {
        if (id !== '') add(root.getElementById(id)?.textContent);
      }
    }
    if (element instanceof HTMLInputElement) {
      if (/^(submit|button|reset|image)$/.test(element.type)) add(element.value || element.alt);
      else add(Array.from(element.labels ?? [], (label) => label.innerText).join(' '));
    }
    add(element.getAttribute('title'));
    for (const image of element.querySelectorAll('img[alt], [aria-label], svg title')) {
      add(image.getAttribute('alt') ?? image.getAttribute('aria-label') ?? image.textContent);
    }
    return parts.join(' ').slice(0, MAX_TEXT);
  };

  const fieldLabel = (field: Element): string => {
    const labels =
      field instanceof HTMLInputElement ||
      field instanceof HTMLTextAreaElement ||
      field instanceof HTMLSelectElement
        ? Array.from(field.labels ?? [], (label) => label.innerText).join(' ')
        : '';
    return (
      clean(labels) ||
      clean(field.getAttribute('aria-label')) ||
      clean(field.getAttribute('placeholder')) ||
      clean(field.getAttribute('name'))
    ).slice(0, 80);
  };
  const about = (field: Element) =>
    [
      field.getAttribute('autocomplete'),
      field.getAttribute('name'),
      field.id,
      fieldLabel(field),
    ].join(' ');
  const isPrivate = (field: Element) =>
    field.hasAttribute(marks.private) ||
    (field instanceof HTMLInputElement && field.type === 'password');
  const isSearchField = (field: Element) =>
    field.getAttribute('type') === 'search' ||
    field.getAttribute('role') === 'searchbox' ||
    /^(q|query|search|keyword|keywords|검색.{0,10}|search.{0,30})$/i.test(
      field.getAttribute('name') ?? '',
    ) ||
    closest(field, '[role=search], search') !== null;

  const describeForm = (form: HTMLFormElement, submitter: Element | null): TargetForm => {
    const controls = Array.from(form.elements);
    const button =
      submitter ??
      controls.find(
        (control) =>
          (control instanceof HTMLButtonElement && control.type === 'submit') ||
          (control instanceof HTMLInputElement && /^(submit|image)$/.test(control.type)),
      ) ??
      null;
    const fields = controls.flatMap((control) => {
      if (control instanceof HTMLInputElement) {
        if (/^(submit|button|reset|image|hidden)$/.test(control.type)) return [];
        if (/^(checkbox|radio)$/.test(control.type) && !control.checked) return [];
      } else if (!(
        control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement
      )) {
        return [];
      }
      const text =
        control instanceof HTMLSelectElement
          ? Array.from(control.selectedOptions, (option) => option.label).join(', ')
          : control.value;
      return [
        {
          label: fieldLabel(control),
          value: text !== '' && isPrivate(control) ? masked : text,
          isFromUser: control.hasAttribute(marks.fromUser),
          ...(control.hasAttribute(marks.myInfo) && {
            myInfo: control.getAttribute(marks.myInfo) ?? '',
          }),
        },
      ];
    });
    // `form.method`는 같은 이름의 칸이 있으면 그 칸을 돌려주므로 속성에서 읽습니다.
    const attribute = (name: string) =>
      button?.getAttribute(`form${name}`) ?? form.getAttribute(name) ?? '';
    const method = attribute('method').toLowerCase();
    const inputs = controls.filter((control) => control instanceof HTMLInputElement);
    let action = document.URL;
    try {
      action = new URL(attribute('action'), document.baseURI).href;
    } catch {
      // 잘못 적힌 주소면 지금 페이지로 보냅니다.
    }
    return {
      method: method === 'post' || method === 'dialog' ? method : 'get',
      action,
      submitName: button ? nameOf(button) : '',
      isSearch: closest(form, '[role=search], search') !== null || inputs.some(isSearchField),
      hasPayment: controls.some((control) => PAYMENT.test(about(control))),
      hasPassword: inputs.some((input) => input.type === 'password'),
      fields,
    };
  };

  const describe = (element: Element): Target => {
    const role = element.getAttribute('role') ?? '';
    const type = element instanceof HTMLInputElement ? element.type : '';
    const isButtonInput = /^(submit|button|reset|image)$/.test(type);
    const isSubmit =
      (element instanceof HTMLButtonElement && element.type === 'submit' && !!element.form) ||
      /^(submit|image)$/.test(type);
    const isEditable = element instanceof HTMLElement && element.isContentEditable;
    let kind: Target['kind'] = 'other';
    if (element.matches('iframe, frame, object, embed, canvas')) kind = 'frame';
    else if (/^(checkbox|radio)$/.test(type) || /^(checkbox|radio|option)$/.test(role)) {
      kind = 'choice';
    } else if (element.matches('option, select')) kind = 'choice';
    else if (
      (element instanceof HTMLInputElement && !isButtonInput) ||
      element instanceof HTMLTextAreaElement ||
      isEditable
    ) {
      kind = 'field';
    } else if (
      element instanceof HTMLAnchorElement &&
      /^https?:$/.test(element.protocol) &&
      role !== 'button' &&
      !element.hasAttribute('onclick') &&
      element.href.split('#')[0] !== document.URL.split('#')[0]
    ) {
      kind = 'link';
    } else if (element.matches('button, input') || /^(button|link|menuitem|tab)/.test(role)) {
      kind = 'button';
    }
    const form =
      (element instanceof HTMLButtonElement ||
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement
        ? element.form
        : null) ?? closest(element, 'form');
    return {
      kind,
      identity: [element.localName, type, element.getAttribute('name') ?? '', element.id].join('|'),
      name: nameOf(element),
      ...(element instanceof HTMLAnchorElement && { href: element.href }),
      isDisclosure:
        element.matches('summary, [role=tab], [aria-expanded], [aria-haspopup]') && !isSubmit,
      isSubmit,
      isMultiline: element instanceof HTMLTextAreaElement || isEditable,
      isSearch: isSearchField(element),
      isFile: type === 'file',
      // 내 정보를 넣은 칸은 가리지만, 에이전트가 다른 글로 바꿀 수 있습니다.
      isSensitive:
        isPrivate(element) && (type === 'password' || !element.hasAttribute(marks.myInfo)),
      isPayment: PAYMENT.test(about(element)),
      ...(form instanceof HTMLFormElement && {
        form: describeForm(form, isSubmit ? element : null),
      }),
    };
  };

  const element = start instanceof Element ? start : start.parentElement;
  if (!element?.isConnected) return { description: { problem: 'gone' }, actor: null };

  let actor: Element = element;
  if (purpose === 'click') {
    const { left, top, width, height } = element.getBoundingClientRect();
    if (width === 0 || height === 0) return { description: { problem: 'gone' }, actor: null };
    let hit: Element | null = document.elementFromPoint(left + width / 2, top + height / 2);
    while (hit?.shadowRoot) {
      const inner: Element | null = hit.shadowRoot.elementFromPoint(
        left + width / 2,
        top + height / 2,
      );
      if (!inner || inner === hit) break;
      hit = inner;
    }
    const pressed = closest(hit, INTERACTIVE) ?? hit;
    const label = pressed instanceof HTMLLabelElement ? pressed.control : null;
    if (!pressed) return { description: { problem: 'covered' }, actor: null };
    if (!contains(element, hit) && !contains(pressed, element) && label !== element) {
      return { description: { problem: 'covered' }, actor: null };
    }
    actor = label ?? (contains(element, pressed) || contains(pressed, element) ? pressed : element);
  }
  return { description: { target: describe(actor) }, actor };
}
/* oxlint-enable unicorn/consistent-function-scoping */

/** 승인받은 뒤 그대로인지 비교할 값입니다. 남은 시간처럼 저절로 바뀌는 숫자는 뺍니다. */
export const fingerprint = (target: Target): string =>
  JSON.stringify(target).replace(/\d{1,2}(:\d{2}){1,2}/g, '0:00');
