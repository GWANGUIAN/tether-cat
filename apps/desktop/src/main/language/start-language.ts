import { setLanguage } from '@tethercat/protocol/language';
import { app } from 'electron';
import { resolveDataPaths } from '../paths.js';
import { loadLanguage } from './language-file.js';

/** `main.ts`가 가장 먼저 불러야 합니다. 다른 파일의 문구는 불러오는 순간에 정해집니다. */
setLanguage(loadLanguage(resolveDataPaths(app.isPackaged).language));
