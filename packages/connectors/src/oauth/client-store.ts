import type { SecretStore } from '@tethercat/core';
import { clientSchema, type OAuthClient } from './grant.js';

/** 사용자가 서비스에 직접 등록한 앱의 정보입니다. 묶음마다 하나를 함께 씁니다. */
export class ClientStore {
  readonly #secrets: SecretStore;
  readonly #clients = new Map<string, OAuthClient>();

  constructor(secrets: SecretStore) {
    this.#secrets = secrets;
  }

  async load(groups: readonly string[]): Promise<void> {
    for (const group of groups) {
      const saved = await this.#secrets.get(`connector-client-${group}`);
      if (saved !== undefined) this.#clients.set(group, clientSchema.parse(JSON.parse(saved)));
    }
  }

  has(group: string): boolean {
    return this.#clients.has(group);
  }

  get(group: string): OAuthClient | undefined {
    return this.#clients.get(group);
  }

  async set(group: string, client: OAuthClient): Promise<void> {
    await this.#secrets.set(`connector-client-${group}`, JSON.stringify(client));
    this.#clients.set(group, client);
  }
}
