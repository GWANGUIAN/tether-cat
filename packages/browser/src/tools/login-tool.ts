import { type AgentTool, defineAgentTool } from '@tethercat/core';
import type { SecretField } from '@tethercat/protocol';
import type { ElementHandle, Frame, Page } from 'playwright-core';
import { z } from 'zod';
import { attempt, browserError } from '../browser-error.js';
import { describeTarget, fingerprint } from '../page/describe-target.js';
import { markFromUser, markSensitiveFields } from '../page/sensitive-fields.js';
import type { Target } from '../policy/target.js';
import type { PageSession } from '../session/page-session.js';
import { hostOf } from './facts.js';
import { refSchema } from './ref.js';

interface Slot {
  field: SecretField;
  element: ElementHandle;
  /** 값을 받기 전의 칸입니다. 넣기 직전에 그대로인지 봅니다. */
  print: string;
}

/** 주소가 없는 안쪽 문서는 그 문서를 만든 화면의 도메인을 씁니다. */
function hostOfFrame(frame: Frame): string {
  let current: Frame | null = frame;
  while (current && /^(about|data|blob):|^$/.test(current.url())) current = current.parentFrame();
  return hostOf((current ?? frame).url());
}

/** 다른 칸에 값을 넣으면 폼의 내용은 달라지므로 그 내용만 빼고 비교합니다. */
const printOf = (target: Target) => {
  const { form, ...field } = target;
  return fingerprint(form ? { ...field, form: { ...form, fields: [] } } : field);
};

/** 숫자를 하나씩 나눠 적는 인증번호 칸이면 이어진 칸을 모두 찾습니다. */
async function splitBoxes(first: ElementHandle): Promise<ElementHandle[]> {
  const boxes = await first.evaluateHandle((start) => {
    if (!(start instanceof HTMLInputElement) || start.maxLength !== 1) return [start];
    let group: Element | null = start.parentElement;
    const inside = () =>
      Array.from(group?.querySelectorAll('input') ?? []).filter((input) => input.maxLength === 1);
    while (group?.parentElement && inside().length < 2) group = group.parentElement;
    const all = inside();
    return all.slice(all.indexOf(start));
  });
  const elements = Array.from((await boxes.getProperties()).values(), (box) => box.asElement());
  return elements.filter((element) => element !== null);
}

export const createLoginTool = (session: PageSession): AgentTool =>
  defineAgentTool({
    name: 'browser_request_login',
    description:
      '로그인에 필요한 값을 사용자에게 폰으로 직접 받아 화면의 칸에 넣습니다. 아이디, 비밀번호, 인증번호에 쓰며, 넣은 값은 알 수 없습니다. 보이는 칸을 한 번에 모두 요청하세요. 넣은 뒤 로그인 버튼은 browser_click으로 누릅니다.',
    inputSchema: z.object({
      reason: z
        .string()
        .min(1)
        .max(200)
        .describe('사용자에게 보일 이유입니다. 짧은 존댓말로 씁니다.'),
      fields: z
        .array(
          z.object({
            ref: refSchema,
            label: z.string().min(1).max(40).describe('칸의 이름입니다. 예: 이메일'),
            kind: z.enum(['text', 'password', 'otp']),
          }),
        )
        .min(1)
        .max(6),
    }),
    kind: 'browser',
    risk: 'none',
    label: '로그인 값을 기다리는 중',
    execute: ({ reason, fields }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        await markSensitiveFields(page, session.vault);
        const slots: Slot[] = [];
        const hosts = new Set<string>();
        for (const [index, { ref, label, kind }] of fields.entries()) {
          const element = await session.find(page, ref);
          const { target } = await describeTarget(element, 'focus');
          if (target.isPayment) {
            throw browserError(
              '결제 정보는 받지 않습니다. browser_ask_user로 사용자가 PC에서 직접 입력하게 하세요.',
              'PERMISSION_DENIED',
            );
          }
          if (target.kind !== 'field' || target.isMultiline || !(await element.isEditable())) {
            throw browserError(`ref ${ref}는 값을 넣을 수 있는 칸이 아닙니다.`);
          }
          const isPassword = await element.evaluate(
            (node) => node instanceof HTMLInputElement && node.type === 'password',
          );
          const frame = await element.ownerFrame();
          if (!frame) throw browserError('칸이 사라졌습니다. browser_read를 다시 호출하세요.');
          hosts.add(hostOfFrame(frame));
          slots.push({
            element,
            print: printOf(target),
            field: {
              name: `field${index + 1}`,
              label,
              kind: isPassword && kind === 'text' ? 'password' : kind,
            },
          });
        }
        const [host] = hosts;
        if (host === undefined || hosts.size > 1) {
          throw browserError('칸마다 사이트가 다릅니다. 한 사이트의 칸만 요청하세요.');
        }
        const topHost = hostOf(page.url());
        const answer = await session.host.requestSecrets({
          host,
          reason,
          fields: slots.map(({ field }) => field),
          signal,
        });
        if (answer.outcome !== 'submitted') {
          return {
            text:
              answer.outcome === 'expired'
                ? '사용자가 제때 입력하지 않았습니다. 다시 요청하지 말고 사용자에게 알리세요.'
                : '사용자가 입력을 취소했습니다. 다시 요청하지 말고 남은 일이 있으면 계속하세요.',
            isError: true,
          };
        }
        for (const value of Object.values(answer.values)) session.vault.add(value);
        const text = await session.act(page, { approved: 'none', canSubmit: true }, undefined, () =>
          fillSlots({ session, page, slots, host, topHost, values: answer.values }),
        );
        return { text: `[알림] 사용자가 값을 입력했습니다.\n${text}` };
      }),
  });

interface FillOptions {
  session: PageSession;
  page: Page;
  slots: readonly Slot[];
  host: string;
  topHost: string;
  values: Record<string, string>;
}

const CHANGED =
  '입력을 기다리는 동안 페이지가 바뀌어 값을 넣지 않았습니다. browser_read로 화면을 확인하세요.';

/** 칸마다 넣기 직전에 도메인과 칸이 그대로인지 다시 봅니다. */
async function fillSlots(options: FillOptions): Promise<void> {
  const { slots, values } = options;
  for (const { field, element, print } of slots) {
    await checkPlace(options, element);
    const { target } = await attempt(describeTarget(element, 'focus'), CHANGED);
    if (printOf(target) !== print) throw browserError(CHANGED);

    const value = values[field.name] ?? '';
    const boxes = field.kind === 'otp' ? await attempt(splitBoxes(element), CHANGED) : [element];
    const parts = boxes.length > 1 ? Array.from(value.trim()) : [value];
    if (parts.length > boxes.length) throw browserError('인증번호가 칸보다 깁니다.');
    for (const box of boxes) await attempt(markFromUser(box), CHANGED);
    for (const [index, box] of boxes.entries()) {
      const part = parts[index];
      if (part === undefined) break;
      await checkPlace(options, box);
      await attempt(box.fill(part), '칸에 값을 넣지 못했습니다. browser_read로 화면을 확인하세요.');
    }
  }
}

/** 사용자가 폰에서 본 사이트에 그대로 있는지 봅니다. */
async function checkPlace(
  { session, page, host, topHost }: FillOptions,
  element: ElementHandle,
): Promise<void> {
  await session.tabs.verify(page);
  const frame = await attempt(element.ownerFrame(), CHANGED);
  const isSamePlace =
    session.tabs.current === page &&
    frame !== null &&
    !frame.isDetached() &&
    hostOf(page.url()) === topHost &&
    hostOfFrame(frame) === host;
  if (!isSamePlace) throw browserError(CHANGED);
}
