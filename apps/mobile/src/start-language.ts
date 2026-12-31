import { setLanguage } from '@tethercat/protocol/language';
import { startingLanguage } from './lib/language.js';

/** 시작점이 가장 먼저 불러야 합니다. 다른 파일의 문구는 불러오는 순간에 정해집니다. */
const language = startingLanguage();
setLanguage(language);
document.documentElement.lang = language;
