import { describeLocalStore } from '@tethercat/client/testing';
import { deleteDB } from 'idb';
import { openIdbLocalStore } from './idb-local-store.js';

describeLocalStore('IndexedDB', async () => {
  const name = crypto.randomUUID();
  await deleteDB(name);
  return { store: await openIdbLocalStore(name), reopen: () => openIdbLocalStore(name) };
});
