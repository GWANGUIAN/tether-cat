import { gmail } from './gmail.js';
import { googleCalendar } from './google-calendar.js';
import { googleDrive } from './google-drive.js';
import type { CatalogEntry } from './types.js';

/** 연동 목록입니다. 항목을 더하면 화면과 실행기에 모두 나타납니다. */
export const catalog: readonly CatalogEntry[] = [gmail, googleCalendar, googleDrive];
