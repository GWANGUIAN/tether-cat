import { deleteIdbLocalStore, listIdbNames, openIdbLocalStore } from '@tethercat/chat';
import type { PhoneStores } from './platform.js';

/** 연결 정보를 두는 `tethercat-vault`처럼 다른 용도로 쓰는 것은 목록에 넣지 않습니다. */
const STORE_NAME = /^tethercat(-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$/;

/** 폰의 화면이 쓰는 IndexedDB입니다. PC마다 하나씩 둡니다. */
export const idbStores: PhoneStores = {
  open: openIdbLocalStore,
  delete: deleteIdbLocalStore,
  list: async () => (await listIdbNames()).filter((name) => STORE_NAME.test(name)),
};
