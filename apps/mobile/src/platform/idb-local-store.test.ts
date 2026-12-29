import { openIdbLocalStore } from '@tethercat/chat';
import { describeLocalStore } from '@tethercat/client/testing';
import { deleteDB } from 'idb';

describeLocalStore('IndexedDB', async () => {
  const name = crypto.randomUUID();
  await deleteDB(name);
  return { store: await openIdbLocalStore(name), reopen: () => openIdbLocalStore(name) };
});
