/** 화면에 보이는 이름입니다. 앱 ID, 폴더, 실행 파일의 이름은 언어와 관계없이 `TetherCat`입니다. */
export const appNames = { ko: '테더캣', other: 'TetherCat' } as const;

/** `locale`은 `ko`나 `en-US`처럼 Windows 표시 언어의 이름입니다. */
export const appNameFor = (locale: string): string =>
  /^ko\b/i.test(locale) ? appNames.ko : appNames.other;
