// docs/concept.md의 색상으로 앱 아이콘을 그린다.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const cat = `<path d="M150 366C120 330 120 270 140 236L134 142C133 128 146 122 156 131L212 178C240 170 272 170 300 178L356 131C366 122 379 128 378 142L372 236C392 270 392 330 362 366C318 408 194 408 150 366Z" fill="#F8FAFC"/>
<path d="M356 131C366 122 379 128 378 142L374 206L318 164Z" fill="#E07A5F"/>
<circle cx="206" cy="280" r="17" fill="#1E293B"/><circle cx="306" cy="280" r="17" fill="#1E293B"/>
<path d="M242 316Q256 332 270 316" stroke="#1E293B" stroke-width="10" fill="none" stroke-linecap="round"/>`;
const svg = (bg, scale = 1) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${bg}<g transform="translate(256 256) scale(${scale}) translate(-256 -262)">${cat}</g></svg>`;
const icon = svg('<rect width="512" height="512" rx="112" fill="#2563EB"/>');
const full = svg('<rect width="512" height="512" fill="#2563EB"/>', 0.8);
fs.writeFileSync('assets/icon.svg', icon);
const b = await chromium.launch({ channel: 'chrome' });
const shot = async (s, size, file) => {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${s}`);
  await p.screenshot({ path: file, omitBackground: true });
  await p.close();
};
await shot(icon, 512, 'assets/icon.png');
await shot(icon, 32, 'assets/tray.png');
const res = '../mobile/android/app/src/main/res';
for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) await shot(full, s, `${res}/mipmap-${d}/ic_launcher.png`);
await b.close();
