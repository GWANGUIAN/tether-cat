import { type AgentTool, defineAgentTool, missingMyInfo, type MyInfoAccess } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import {
  MY_INFO_ITEMS,
  type MyInfoItem,
  myInfoItemSchema,
  myInfoLabels,
  type MyInfoValues,
} from '@tethercat/protocol';
import type { ElementHandle, Page } from 'playwright-core';
import { z } from 'zod';
import { attempt, browserError } from '../browser-error.js';
import { describeTarget } from '../page/describe-target.js';
import { markMyInfo, markSensitiveFields } from '../page/sensitive-fields.js';
import type { PageSession } from '../session/page-session.js';
import { hostOf } from '../tools/facts.js';
import { checkPlace, hostOfElement, type Place, PLACE_CHANGED, printOf } from '../tools/place.js';
import { refSchema } from '../tools/ref.js';
import { type FieldPlan, planFill } from './plan-fill.js';
import { readHints } from './read-hints.js';
import { writeField } from './write-field.js';

interface Slot {
  element: ElementHandle;
  print: string;
}

/** 항목 하나와 그 값을 넣을 칸들입니다. */
interface Group {
  item: MyInfoItem;
  slots: Slot[];
}

const inputSchema = z.object({
  fields: z
    .array(
      z.object({
        item: myInfoItemSchema,
        refs: z
          .array(refSchema)
          .min(1)
          .max(4)
          .describe('칸의 ref입니다. 값을 나눠 적는 칸이면 화면에 보이는 순서대로 모두 넣습니다.'),
      }),
    )
    .min(1)
    .max(6),
});

const namesOf = (items: readonly MyInfoItem[]) =>
  items.map((item) => myInfoLabels[item]).join(', ');

/** 등록한 값을 PC가 직접 넣습니다. 값은 결과와 오류 어디에도 넣지 않습니다. */
export const createFillMyInfoTool = (session: PageSession, myInfo: MyInfoAccess): AgentTool =>
  defineAgentTool({
    name: 'fill_my_info',
    description:
      '웹페이지의 칸에 사용자가 등록한 이름(name), 전화번호(phone), 생년월일(birthDate)을 넣습니다. 값은 알려 주지 않습니다. 필요한 칸을 한 번에 모두 넣으세요. 하이픈, 날짜 형식, 나뉜 칸, 고르는 목록은 알아서 맞춥니다. 처음 쓰는 사이트면 앱이 승인을 받으므로 미리 묻지 마세요.',
    inputSchema,
    kind: 'browser',
    // 실제로 넣었을 때만 과정에 남깁니다.
    silent: true,
    staysLocal: true,
    label: tr('내 정보를 입력하는 중', 'Filling in your info'),
    inspect: ({ fields }, { signal }) =>
      session.run(signal, async () => {
        const items = MY_INFO_ITEMS.filter((item) => fields.some((field) => field.item === item));
        await requireValues(myInfo, items);
        const page = await session.page();
        await markSensitiveFields(page, session.vault);
        const host = hostOf(page.url());
        const groups: Group[] = [];
        for (const { item, refs } of fields) {
          const slots: Slot[] = [];
          for (const ref of refs) slots.push(await findSlot(session, page, ref, host));
          groups.push({ item, slots });
        }
        const place: Place = { page, topHost: host, host };
        const title = await page.title();
        return {
          risk: (await myInfo.isAllowedSite(host)) ? 'none' : 'personal',
          title: tr('이 사이트에 내 정보를 입력할까요?', 'Enter your info on this site?'),
          site: host,
          preview: () => ({
            facts: [
              { label: tr('사이트', 'Site'), value: host, emphasis: true },
              { label: tr('페이지', 'Page'), value: session.vault.redact(title.slice(0, 200)) },
              { label: tr('입력할 항목', 'Info to enter'), value: namesOf(items) },
              {
                label: tr('알림', 'Note'),
                value: tr(
                  '보내지 않아도 사이트가 입력한 값을 읽을 수 있어요',
                  'The site can read what’s entered even before it’s submitted',
                ),
              },
            ],
          }),
          execute: () =>
            session.run(signal, () => fillGroups({ session, myInfo, place, groups, items })),
        };
      }),
  });

/** 스위치를 끄거나 지웠으면 바로 멈춥니다. */
async function requireValues(
  myInfo: MyInfoAccess,
  items: readonly MyInfoItem[],
): Promise<MyInfoValues> {
  const values = await myInfo.usable();
  const missing = items.filter((item) => values[item] === undefined);
  if (missing.length > 0) throw browserError(missingMyInfo(missing), 'NOT_FOUND');
  return values;
}

async function findSlot(
  session: PageSession,
  page: Page,
  ref: string,
  host: string,
): Promise<Slot> {
  const element = await session.find(page, ref);
  const { target } = await describeTarget(element, 'focus');
  if ((await hostOfElement(element)) !== host) {
    throw browserError(
      '다른 사이트의 화면을 끼워 넣은 칸이라 내 정보를 넣지 않습니다. 필요하면 그 사이트를 browser_open으로 직접 여세요.',
      'PERMISSION_DENIED',
    );
  }
  if (target.isPayment || target.isSensitive) {
    throw browserError(
      '비밀번호, 인증번호, 주민등록번호, 결제 정보 칸에는 내 정보를 넣지 않습니다.',
      'PERMISSION_DENIED',
    );
  }
  const { type } = await readHints(element);
  const isWritable =
    /^(text|tel|number|date|search|select)$/.test(type) && (await element.isEditable());
  if (!isWritable) throw browserError(`ref ${ref}는 내 정보를 넣을 수 있는 칸이 아닙니다.`);
  return { element, print: printOf(target) };
}

interface FillOptions {
  session: PageSession;
  myInfo: MyInfoAccess;
  place: Place;
  groups: readonly Group[];
  items: MyInfoItem[];
}

async function fillGroups({
  session,
  myInfo,
  place,
  groups,
  items,
}: FillOptions): Promise<{ text: string }> {
  // 승인을 기다리는 동안 바꾸거나 지웠을 수 있어 다시 읽습니다.
  const values = await requireValues(myInfo, items);
  const filled = new Set<MyInfoItem>();
  const doubtful = new Set<MyInfoItem>();
  let screen: string;
  try {
    screen = await session.act(
      place.page,
      { approved: 'none', canSubmit: false },
      undefined,
      async () => {
        for (const { item, slots } of groups) {
          const value = values[item] ?? '';
          const plans = await planGroup(item, value, slots);
          for (const [index, { element, print }] of slots.entries()) {
            const plan = plans[index];
            if (!plan) continue;
            const { target } = await attempt(describeTarget(element, 'focus'), PLACE_CHANGED);
            if (printOf(target) !== print) throw browserError(PLACE_CHANGED);
            await attempt(markMyInfo(element, item), PLACE_CHANGED);
            session.vault.addFilled(item, value);
            const isAccepted = await writeField(element, plan, () =>
              checkPlace(session, place, element),
            );
            filled.add(item);
            if (!isAccepted) doubtful.add(item);
          }
        }
      },
    );
  } finally {
    // 도중에 실패해도 이미 넣은 항목은 기록에 남깁니다.
    if (filled.size > 0) await myInfo.used([...filled], place.host);
  }
  return {
    text: [
      `[알림] ${namesOf([...filled])} 항목을 입력했습니다. 값은 가려집니다.`,
      ...(doubtful.size > 0
        ? [`[알림] ${namesOf([...doubtful])} 칸이 형식을 받지 않았을 수 있습니다. 확인하세요.`]
        : []),
      screen,
    ].join('\n'),
  };
}

async function planGroup(
  item: MyInfoItem,
  value: string,
  slots: readonly Slot[],
): Promise<FieldPlan[]> {
  const hints = await attempt(
    Promise.all(slots.map(({ element }) => readHints(element))),
    PLACE_CHANGED,
  );
  const plan = planFill(item, value, hints);
  if ('problem' in plan) throw browserError(plan.problem);
  return plan.fields;
}
