import { myInfoToken } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import { type ApprovalPreview, MY_INFO_ITEMS, myInfoLabels } from '@tethercat/protocol';
import type { Page } from 'playwright-core';
import { markedMyInfo } from '../page/sensitive-fields.js';
import type { Target } from '../policy/target.js';
import type { SecretVault } from '../secrets/secret-vault.js';

const MAX_FIELD = 2_000;

export const hostOf = (url: string): string => (URL.canParse(url) ? new URL(url).host : '') || url;

const shorten = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length)}…` : text;

/** 진행 과정과 승인 제목에 쓸 짧은 이름입니다. */
export const shortName = (name: string): string => shorten(name.replace(/\s+/g, ' ').trim(), 40);

interface PreviewOptions {
  page: Page;
  target?: Target | undefined;
  note?: string | undefined;
  vault: SecretVault;
}

/** 어느 사이트에서 무엇을 보내는지 보여 줍니다. 민감한 칸의 값은 이미 가려져 있습니다. */
export async function previewTarget({
  page,
  target,
  note,
  vault,
}: PreviewOptions): Promise<() => ApprovalPreview> {
  const title = await page.title();
  const url = page.url();
  const form = target?.form;
  const fields = (form?.fields ?? []).filter(({ value }) => value !== '');
  // 폼이 아닌 곳에서 보내는 버튼은 무엇을 보내는지 알 수 없어, 화면에 넣은 항목을 모두 보여 줍니다.
  const marked = form ? form.fields.map(({ myInfo }) => myInfo) : await markedMyInfo(page);
  const included = MY_INFO_ITEMS.filter((item) => marked.includes(item));
  const facts = [
    { label: tr('사이트', 'Site'), value: hostOf(url) },
    ...(included.length === 0
      ? []
      : [
          {
            label: form
              ? tr('들어 있는 내 정보', 'Your info included')
              : tr('화면에 넣은 내 정보', 'Your info on this page'),
            value: included.map((item) => myInfoLabels[item]).join(', '),
          },
        ]),
    { label: tr('페이지', 'Page'), value: shorten(title, 200) },
    ...(target
      ? [
          {
            label: tr('누를 곳', 'To click'),
            value: shorten(target.name, 300) || tr('이름이 없는 버튼', 'Unnamed button'),
          },
        ]
      : []),
    ...(target?.kind === 'link'
      ? [{ label: tr('열 주소', 'Opens'), value: shorten(target.href ?? '', 500) }]
      : []),
    ...(form && hostOf(form.action) !== hostOf(url)
      ? [{ label: tr('보낼 곳', 'Sends to'), value: hostOf(form.action) }]
      : []),
    ...(note === undefined ? [] : [{ label: tr('알림', 'Note'), value: note }]),
  ];
  const body = fields
    .map(({ label, value, myInfo }) => {
      const item = MY_INFO_ITEMS.find((candidate) => candidate === myInfo);
      return `${label || tr('이름 없는 칸', 'Unnamed field')}: ${item ? myInfoToken(item) : shorten(value, MAX_FIELD)}`;
    })
    .join('\n');
  return () => ({
    facts: facts.map(({ label, value }) => ({ label, value: vault.redact(value) })),
    ...(body !== '' && { body: vault.redact(body) }),
  });
}
