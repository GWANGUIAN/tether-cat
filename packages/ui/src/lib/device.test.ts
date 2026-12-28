import { expect, it } from 'vitest';
import { detectDevice } from './device.js';

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15';
const android = 'Mozilla/5.0 (Linux; Android 17; SM-F741N) AppleWebKit/537.36 Chrome/159.0.0.0';
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0';
const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0';

it.each([
  ['아이폰', iphone, 5, { os: 'ios', isInAppBrowser: false }],
  ['아이패드', mac, 5, { os: 'ios', isInAppBrowser: false }],
  ['Mac', mac, 0, { os: 'other', isInAppBrowser: false }],
  ['Windows 터치 PC', windows, 10, { os: 'other', isInAppBrowser: false }],
  ['안드로이드', android, 5, { os: 'android', isInAppBrowser: false }],
  ['아이폰 카카오톡', `${iphone} KAKAOTALK 26.1.0`, 5, { os: 'ios', isInAppBrowser: true }],
  ['안드로이드 WebView', `${android}; wv)`, 5, { os: 'android', isInAppBrowser: true }],
])('%s', (_, userAgent, maxTouchPoints, expected) => {
  expect(detectDevice({ userAgent, maxTouchPoints })).toEqual(expected);
});
