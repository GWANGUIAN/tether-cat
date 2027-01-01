import type { CareReason } from './care-reason.js';

/** 명령에 직접 적은 코드에서 찾는 표현입니다. 모두 찾지는 못하며, 파일로 만든 스크립트와 같은 한계가 있습니다. */
const checks: readonly (readonly [CareReason, RegExp])[] = [
  [
    'deletes',
    /\b(unlink|rm|rmdir|rmtree|remove|removedirs|truncate|rename|renames|replace_file|move|cpSync|copyFile\w*|copyfile|copytree)(Sync)?\s*\(/,
  ],
  [
    'overwrites',
    /writeFile|appendFile|createWriteStream|write_text|write_bytes|\.openSync|\bopen\s*\([^)]*,\s*(?!encoding|['"]rb?['"])|\.open\s*\(|outputFile/,
  ],
  [
    'sends',
    /\bfetch\b|https?\b|\bnet\b|\btls\b|\bdgram\b|\bdns\b|WebSocket|XMLHttpRequest|socket|urllib|requests|smtplib|ftplib|paramiko|axios|undici|nodemailer/,
  ],
  [
    'hidden',
    /child_process|\bexec\w*|\bspawn\w*|\bfork\w*|\bsystem\b|popen|subprocess|\beval\b|\bFunction\b|\bimport\s*\(|__\w+__|importlib|getattr|globals|\bcompile\b|ctypes|worker_threads|\bvm\b|base64|atob|fromCharCode|\\x|\\u|\bchr\s*\(|\.constructor\b|\bReflect\b|\bpty\b|createRequire/,
  ],
  [
    'system',
    /winreg|\bkill\b|\bos\.environ|\bgetenv\b|process\.(env|binding|dlopen|chdir)|\bchdir\b|\bchmod|\bchown|symlink/,
  ],
  ['screen', /pyautogui|pynput|robotjs|nut-js|win32api|win32gui|uiautomation/],
  // 이름을 조각내 부르면 위의 표현으로 찾을 수 없습니다.
  ['hidden', /[\w)\]]\[(?!\s*(?:-?\d*(?::-?\d*)?|\w+|'[\w -]*'|"[\w -]*")\s*\](?!\s*\())/],
];

export interface InlineCode {
  care?: CareReason;
  /** 코드에 글자로 적힌 파일 위치입니다. */
  paths: string[];
}

export function scanInlineCode(code: string): InlineCode {
  const care = checks.find(([, pattern]) => pattern.test(code))?.[0];
  const literals = [...code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map(
    ([, single, double, template]) => single ?? double ?? template ?? '',
  );
  return {
    ...(care && { care }),
    paths: literals.filter(looksLikePath),
  };
}

/** `'\\n'`이나 `'/'`처럼 글을 나누는 기호와 문장은 뺍니다. */
function looksLikePath(text: string): boolean {
  if (/^(\\[nrt0]|[\\/])*$/.test(text)) return false;
  return /^([\\/~.]|[a-z]:[\\/])|\.\.[\\/]/i.test(text) || (/[\\/]/.test(text) && !/\s/.test(text));
}
