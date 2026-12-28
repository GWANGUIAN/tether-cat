import { createMemoryLocalStore } from './memory-local-store.js';
import { describeLocalStore } from './local-store-contract.js';

describeLocalStore('메모리', async () => {
  const store = createMemoryLocalStore();
  return { store, reopen: async () => store };
});
