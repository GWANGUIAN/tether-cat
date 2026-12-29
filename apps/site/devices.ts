/**
 * 지원 기기입니다. 첫 화면의 목록을 이 데이터로 만듭니다.
 * 글은 `views/ko.json`, `views/en.json`의 키입니다. `button`이 없으면 지원 예정으로 보입니다.
 */
interface SupportedDevice {
  id: string;
  name: string;
  version?: string;
  description?: string;
  button?: { label: string; opensWebApp?: boolean };
}

const groups: { name: string; devices: SupportedDevice[] }[] = [
  {
    name: 'pc',
    devices: [
      {
        id: 'windows',
        name: 'windows-pc',
        version: 'windows-11',
        description: 'this-is-the-app-that-does',
        button: { label: 'install-on-windows' },
      },
      { id: 'macos', name: 'macos' },
    ],
  },
  {
    name: 'mobile',
    devices: [
      {
        id: 'android',
        name: 'android',
        version: 'android-8-or-later',
        description: 'scan-the-qr-code-in-the',
        button: { label: 'how-to-get-the-apk' },
      },
      {
        id: 'ios',
        name: 'iphone-and-ipad',
        version: 'ios-18-4-or-later',
        description: 'no-app-store-needed-open-it',
        button: { label: 'open-the-web-app', opensWebApp: true },
      },
    ],
  },
];

const paragraph = (name: string, key: string | undefined) =>
  key === undefined ? '' : `<p class="${name}">{{${key}}}</p>`;

function deviceRow({ id, name, version, description, button }: SupportedDevice): string {
  const link = button?.opensWebApp
    ? 'data-web href="https://app.tethercat.app/"'
    : `href="/{{lang}}/install/#${id}"`;
  const action = button
    ? `<a class="btn soft" ${link}>{{${button.label}}}</a>`
    : paragraph('badge', 'planned');
  return `<article data-device="${id}"><h4>{{${name}}}</h4>${paragraph('ver', version)}${paragraph('desc', description)}${action}</article>`;
}

/** PC와 모바일로 나눈 목록입니다. */
export const deviceList = groups
  .map(
    ({ name, devices }) =>
      `<section><h3>{{${name}}}</h3>${devices.map((device) => deviceRow(device)).join('')}</section>`,
  )
  .join('');
