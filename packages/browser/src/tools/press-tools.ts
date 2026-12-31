import { type AgentTool, defineAgentTool, type InspectedToolCall } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import type { Risk } from '@tethercat/protocol';
import type { ElementHandle, Page } from 'playwright-core';
import { z } from 'zod';
import { browserError } from '../browser-error.js';
import { describeTarget, fingerprint, type FoundTarget } from '../page/describe-target.js';
import { markSensitiveFields } from '../page/sensitive-fields.js';
import { isCaptchaUrl } from '../policy/captcha.js';
import { classifyClick, classifyKey } from '../policy/classify-risk.js';
import type { Target } from '../policy/target.js';
import type { PageSession } from '../session/page-session.js';
import { previewTarget, shortName } from './facts.js';
import { refSchema } from './ref.js';

const CHANGED =
  '확인하는 동안 페이지나 버튼이 바뀌어 누르지 않았습니다. browser_read로 화면을 다시 확인하세요.';

const withoutHash = (url: string) => url.split('#', 1)[0] ?? '';

interface Press {
  session: PageSession;
  page: Page;
  found: FoundTarget | undefined;
  risk: Risk | 'none';
  /** 지금도 같은 요소가 눌리는지 다시 찾습니다. */
  findAgain: () => Promise<FoundTarget | undefined>;
  press: () => Promise<void>;
  signal: AbortSignal;
  title: string;
}

/** 누르기와 키 입력이 함께 쓰는 절차입니다. 위험을 정하고, 승인 뒤 그대로인지 다시 확인하고 누릅니다. */
async function inspectPress({
  session,
  page,
  found,
  risk: classified,
  findAgain,
  press,
  signal,
  title,
}: Press): Promise<InspectedToolCall> {
  const url = withoutHash(page.url());
  const print = found ? fingerprint(found.target) : '';
  const key = `${url}\n${print}`;
  const stopped = session.escalations.get(key);
  // 지난번에 막힌 이유가 더 구체적입니다. 결제 확인 창을 띄운 버튼은 결제로 승인받습니다.
  const risk =
    stopped && (classified === 'none' || classified === 'unknown') ? stopped.risk : classified;
  return {
    risk,
    title,
    preview: await previewTarget({
      page,
      target: found?.target,
      note: stopped?.note,
      vault: session.vault,
    }),
    execute: () =>
      session.run(signal, async () => {
        const current = await session.page();
        const again = current === page ? await findAgain() : undefined;
        const isSame =
          current === page &&
          withoutHash(page.url()) === url &&
          (again ? fingerprint(again.target) : '') === print &&
          (await isSameElement(found, again));
        if (!isSame) throw browserError(CHANGED);
        const text = await session.act(
          page,
          {
            approved: risk,
            canSubmit: canSubmit(found?.target),
            ...(stopped?.dialogText !== undefined && { dialogText: stopped.dialogText }),
          },
          key,
          press,
        );
        return { text };
      }),
  };
}

/** 판단할 때 이미 보내는 동작으로 보고 허용한 폼입니다. 로그인과 검색만 여기에 옵니다. */
const canSubmit = (target: Target | undefined): boolean =>
  target?.form !== undefined &&
  (target.isSubmit || target.kind === 'field') &&
  hasUserValue(target);

const hasUserValue = ({ form }: Target) =>
  form?.fields.some(({ isFromUser }) => isFromUser) ?? false;

/** 검색처럼 묻지 않던 폼도 내 정보가 들어 있으면 보낼 때마다 묻습니다. */
const withMyInfo = (
  risk: Risk | 'none',
  target: Target | undefined,
  isSending: boolean,
): Risk | 'none' => {
  const hasMyInfo = target?.form?.fields.some(({ myInfo }) => myInfo !== undefined) ?? false;
  return risk === 'none' && isSending && hasMyInfo ? 'personal' : risk;
};

const isSameElement = async (a?: FoundTarget, b?: FoundTarget): Promise<boolean> =>
  a && b ? a.element.evaluate((node, other) => node === other, b.element) : a === b;

async function rejectCaptcha(element: ElementHandle): Promise<void> {
  const frame = await element.ownerFrame();
  if (frame && isCaptchaUrl(frame.url())) {
    throw browserError(
      '캡차는 대신 풀지 않습니다. browser_ask_user로 사용자가 PC에서 직접 하게 하세요.',
      'PERMISSION_DENIED',
    );
  }
}

/** 초점이 있는 요소입니다. 하위 프레임과 숨은 영역 안까지 찾습니다. */
async function focusedElement(page: Page): Promise<ElementHandle | undefined> {
  let frame = page.mainFrame();
  for (;;) {
    const handle = await frame.evaluateHandle(() => {
      let active = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      return active === document.body ? null : active;
    });
    const element = handle.asElement();
    if (!element) return undefined;
    const inner = await element.contentFrame();
    if (!inner) return element;
    frame = inner;
  }
}

const KEYS = [
  'Enter',
  'Space',
  'Escape',
  'Tab',
  'Shift+Tab',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
] as const;

export const createPressTools = (session: PageSession): AgentTool[] => [
  defineAgentTool({
    name: 'browser_click',
    description:
      '화면의 요소를 누릅니다. 보내기, 결제, 삭제, 게시로 보이거나 무엇을 하는지 분명하지 않은 버튼은 앱이 사용자에게 승인을 받습니다. 미리 묻지 말고 바로 부르세요. 누른 뒤의 화면을 돌려줍니다.',
    inputSchema: z.object({ ref: refSchema }),
    kind: 'browser',
    label: tr('화면의 버튼을 누르는 중', 'Clicking a button on the page'),
    inspect: ({ ref }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        await markSensitiveFields(page, session.vault);
        const element = await session.find(page, ref);
        await rejectCaptcha(element);
        const found = await describeTarget(element, 'click');
        await rejectCaptcha(found.element);
        const { target } = found;
        rejectUnusable(target);
        return inspectPress({
          session,
          page,
          found,
          risk: withMyInfo(classifyClick(target), target, target.isSubmit),
          findAgain: () => describeTarget(element, 'click'),
          press: () => element.click(),
          signal,
          title: pressTitle(session, target),
        });
      }),
  }),
  defineAgentTool({
    name: 'browser_press_key',
    description:
      '키보드의 키 하나를 누릅니다. Enter와 Space는 초점이 있는 버튼을 누르거나 폼을 보낼 수 있어, 필요하면 앱이 승인을 받습니다.',
    inputSchema: z.object({ key: z.enum(KEYS) }),
    kind: 'browser',
    label: ({ key }) => tr(`${key} 키를 누르는 중`, `Pressing ${key}`),
    inspect: ({ key }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        await markSensitiveFields(page, session.vault);
        const find = async () => {
          const element = await focusedElement(page);
          if (!element) return undefined;
          await rejectCaptcha(element);
          return describeTarget(element, 'focus');
        };
        const found = await find();
        const isPress = key === 'Enter' || key === 'Space';
        if (isPress && found) rejectUnusable(found.target);
        return inspectPress({
          session,
          page,
          found,
          risk: isPress
            ? withMyInfo(classifyKey(key, found?.target), found?.target, key === 'Enter')
            : 'none',
          findAgain: find,
          press: () => page.keyboard.press(key),
          signal,
          title: tr(`${key} 키를 누를까요?`, `Press ${key}?`),
        });
      }),
  }),
];

function rejectUnusable(target: Target): void {
  if (target.kind === 'frame') {
    throw browserError(
      '안쪽 화면 전체는 누를 수 없습니다. browser_read에 보이는 안쪽 요소의 ref를 쓰세요. 없으면 browser_ask_user로 사용자에게 맡기세요.',
    );
  }
  if (target.isFile) throw browserError('파일은 browser_upload로 올리세요.');
  if (target.href !== undefined && !/^(https?|javascript|blob|data|about):/i.test(target.href)) {
    throw browserError('다른 프로그램을 여는 링크라 누르지 않았습니다.', 'PERMISSION_DENIED');
  }
}

const pressTitle = ({ vault }: PageSession, { name, kind }: Target): string => {
  const what = kind === 'link' ? tr('링크를', 'link') : tr('버튼을', 'button');
  return name === ''
    ? tr(`이름이 없는 ${what} 누를까요?`, `Click an unnamed ${what}?`)
    : tr(
        `“${shortName(vault.redact(name))}” ${what} 누를까요?`,
        `Click the ${what} “${shortName(vault.redact(name))}”?`,
      );
};
