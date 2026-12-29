/**
 * 지원 기기입니다. 첫 화면의 목록과 설치 안내의 메뉴를 이 데이터로 만듭니다.
 * 글은 `views/ko.json`, `views/en.json`의 키입니다. `button`이 없으면 지원 예정으로 보입니다.
 */
interface SupportedDevice {
  id: string;
  name: string;
  version?: string;
  description?: string;
  button?: { label: string; opensWebApp?: boolean };
}

const devices: SupportedDevice[] = [
  {
    id: 'windows',
    name: 'windows-pc',
    version: 'windows-11',
    description: 'this-is-the-app-that-does',
    button: { label: 'install-on-windows' },
  },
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
  { id: 'macos', name: 'macos' },
];

const paragraph = (name: string, key: string | undefined) =>
  key === undefined ? '' : `<p class="${name}">{{${key}}}</p>`;

export const deviceList = devices
  .map(({ id, name, version, description, button }) => {
    const link = button?.opensWebApp
      ? 'data-web href="https://app.tethercat.app/"'
      : `href="/{{lang}}/install/#${id}"`;
    const action = button
      ? `<a class="btn soft" ${link}>{{${button.label}}}</a>`
      : paragraph('badge', 'planned');
    return `<article data-device="${id}"><h3>{{${name}}}</h3>${paragraph('ver', version)}${paragraph('desc', description)}${action}</article>`;
  })
  .join('');

export const deviceMenu = devices
  .filter(({ button }) => button)
  .map(({ id, name }) => `<a href="#${id}">{{${name}}}</a>`)
  .join('');
