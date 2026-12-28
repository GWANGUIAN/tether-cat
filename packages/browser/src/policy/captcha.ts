import type { Page } from 'playwright-core';

const CAPTCHA_FRAME =
  /^https:\/\/([\w-]+\.)*(google\.com|recaptcha\.net)\/recaptcha\/|^https:\/\/([\w-]+\.)*(hcaptcha\.com|challenges\.cloudflare\.com|arkoselabs\.com|funcaptcha\.com|geetest\.com|captcha-delivery\.com)\//;

/** 사람인지 확인하는 화면입니다. 에이전트가 누르지 못하게 합니다. */
export const isCaptchaUrl = (url: string): boolean => CAPTCHA_FRAME.test(url);

/** 사용자가 직접 풀어야 하는 캡차가 보입니다. 뒤에서 조용히 검사하는 배지는 뺍니다. */
export async function hasVisibleCaptcha(page: Page): Promise<boolean> {
  for (const frame of page.frames()) {
    if (!isCaptchaUrl(frame.url()) || frame.url().includes('size=invisible')) continue;
    try {
      const element = await frame.frameElement();
      const box = (await element.isVisible()) ? await element.boundingBox() : null;
      if (box && box.width > 30 && box.height > 30) return true;
    } catch {
      // 그사이 사라진 프레임입니다.
    }
  }
  return false;
}
