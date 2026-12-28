import type { SecretName, SecretStore } from '../ports/secret-store.js';

export class MemorySecretStore implements SecretStore {
  readonly values = new Map<SecretName, string>();

  get = async (name: SecretName) => this.values.get(name);
  set = async (name: SecretName, value: string) => void this.values.set(name, value);
  delete = async (name: SecretName) => void this.values.delete(name);
}
