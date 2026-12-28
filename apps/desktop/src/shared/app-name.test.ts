import { expect, it } from 'vitest';
import { appNameFor } from './app-name.js';

it('한국어에서만 한글 이름을 씁니다', () => {
  expect(['ko', 'ko-KR', 'KO'].map(appNameFor)).toEqual(['테더캣', '테더캣', '테더캣']);
  // kok(콩칸어)처럼 글자만 비슷한 언어는 한국어가 아닙니다.
  expect(['en-US', 'ja', 'kok-IN', ''].map(appNameFor)).toEqual(Array(4).fill('TetherCat'));
});
