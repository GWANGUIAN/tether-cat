// 실제 사이트에서 도구가 입력 칸을 찾는지 확인한다. 값을 입력하거나 제출하지 않는다.
import { BrowserController } from '../src/browser.js';
import { loadConfig } from '../src/config.js';
import { rm, tmp } from '../test/helpers.js';
const dir = tmp();
const b = new BrowserController(loadConfig({ dataDir: dir }));
try {
  for (const p of ['/notes/app/login', '/notes/app', '/otp-login']) {
    const t = Date.now();
    const s = await b.open(`https://practice.expandtesting.com${p}`);
    console.log(`\n${p}: ${s.length}자, ${Date.now() - t}ms, ${s.split('\n')[0]}`);
    console.log(s.split('\n').filter((l) => /textbox|button "|Login|Add Note/.test(l)).slice(0, 12).join('\n'));
  }
} finally {
  await b.close();
  rm(dir);
}
