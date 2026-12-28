import type { SecretVault } from '../storage/secret-vault.js';

export function createMemoryVault(): SecretVault {
  let saved: string | undefined;
  return {
    read: async () => saved,
    write: async (value) => {
      saved = value;
    },
    delete: async () => {
      saved = undefined;
    },
  };
}
