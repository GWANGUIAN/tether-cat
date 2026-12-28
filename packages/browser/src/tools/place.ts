import type { ElementHandle, Frame, Page } from 'playwright-core';
import { attempt, browserError } from '../browser-error.js';
import { fingerprint } from '../page/describe-target.js';
import type { Target } from '../policy/target.js';
import type { PageSession } from '../session/page-session.js';
import { hostOf } from './facts.js';

export const PLACE_CHANGED =
  '입력을 기다리는 동안 페이지가 바뀌어 값을 넣지 않았습니다. browser_read로 화면을 확인하세요.';

/** 주소가 없는 안쪽 문서는 그 문서를 만든 화면의 도메인을 씁니다. */
export function hostOfFrame(frame: Frame): string {
  let current: Frame | null = frame;
  while (current && /^(about|data|blob):|^$/.test(current.url())) current = current.parentFrame();
  return hostOf((current ?? frame).url());
}

export async function hostOfElement(element: ElementHandle): Promise<string> {
  const frame = await element.ownerFrame();
  if (!frame) throw browserError('칸이 사라졌습니다. browser_read를 다시 호출하세요.');
  return hostOfFrame(frame);
}

/** 다른 칸에 값을 넣으면 폼의 내용은 달라지므로 그 내용만 빼고 비교합니다. */
export const printOf = (target: Target): string => {
  const { form, ...field } = target;
  return fingerprint(form ? { ...field, form: { ...form, fields: [] } } : field);
};

/** 사용자가 폰에서 보고 허용한 곳입니다. */
export interface Place {
  page: Page;
  /** 최상위 화면의 도메인입니다. */
  topHost: string;
  /** 칸이 있는 화면의 도메인입니다. */
  host: string;
}

/** 값을 넣기 직전에 그 사이트에 그대로 있는지 봅니다. */
export async function checkPlace(
  session: PageSession,
  { page, topHost, host }: Place,
  element: ElementHandle,
): Promise<void> {
  await session.tabs.verify(page);
  const frame = await attempt(element.ownerFrame(), PLACE_CHANGED);
  const isSamePlace =
    session.tabs.current === page &&
    frame !== null &&
    !frame.isDetached() &&
    hostOf(page.url()) === topHost &&
    hostOfFrame(frame) === host;
  if (!isSamePlace) throw browserError(PLACE_CHANGED);
}
