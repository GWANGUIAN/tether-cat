import type { ApprovalPreview } from '@tethercat/protocol';
import type { Page } from 'playwright-core';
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
  const facts = [
    { label: '사이트', value: hostOf(url) },
    { label: '페이지', value: shorten(title, 200) },
    ...(target
      ? [{ label: '누를 곳', value: shorten(target.name, 300) || '이름이 없는 버튼' }]
      : []),
    ...(target?.kind === 'link'
      ? [{ label: '열 주소', value: shorten(target.href ?? '', 500) }]
      : []),
    ...(form && hostOf(form.action) !== hostOf(url)
      ? [{ label: '보낼 곳', value: hostOf(form.action) }]
      : []),
    ...(note === undefined ? [] : [{ label: '알림', value: note }]),
  ];
  const body = fields
    .map(({ label, value }) => `${label || '이름 없는 칸'}: ${shorten(value, MAX_FIELD)}`)
    .join('\n');
  return () => ({
    facts: facts.map(({ label, value }) => ({ label, value: vault.redact(value) })),
    ...(body !== '' && { body: vault.redact(body) }),
  });
}
