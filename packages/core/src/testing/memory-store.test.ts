import { createMemoryStore } from './memory-store.js';
import { describeStore } from './store-contract.js';

describeStore('메모리', createMemoryStore);
