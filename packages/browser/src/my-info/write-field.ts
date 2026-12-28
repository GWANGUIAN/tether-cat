import type { ElementHandle } from 'playwright-core';
import { attempt } from '../browser-error.js';
import type { FieldPlan } from './plan-fill.js';

const FAILED = '칸에 내 정보를 넣지 못했습니다. browser_read로 화면을 확인하세요.';

/**
 * 칸이 받는 첫 형식으로 넣습니다. 받는 형식이 없으면 가장 그럴듯한 형식을 남기고 `false`를
 * 돌려줍니다. `checkPlace`는 넣을 때마다 바로 앞에서 부릅니다.
 */
export async function writeField(
  element: ElementHandle,
  plan: FieldPlan,
  checkPlace: () => Promise<void>,
): Promise<boolean> {
  if (plan.kind === 'option') {
    await checkPlace();
    await attempt(element.selectOption({ index: plan.index }, { timeout: 5_000 }), FAILED);
    return true;
  }
  for (const text of plan.texts) {
    await checkPlace();
    await attempt(element.fill(text), FAILED);
    if (await attempt(accepts(element, text), FAILED)) return true;
  }
  if (plan.texts.length > 1) {
    await checkPlace();
    await attempt(element.fill(plan.texts[0]), FAILED);
  }
  return false;
}

/** 페이지가 하이픈을 넣거나 빼는 것은 괜찮지만, 잘리거나 지워지면 받지 않은 것입니다. */
async function accepts(element: ElementHandle, text: string): Promise<boolean> {
  const { value, isValid } = await element.evaluate((node) =>
    node instanceof HTMLInputElement
      ? { value: node.value, isValid: node.validity.valid }
      : { value: '', isValid: false },
  );
  return isValid && essence(value) === essence(text);
}

const essence = (value: string) => value.replace(/[^\p{L}\p{N}]/gu, '');
