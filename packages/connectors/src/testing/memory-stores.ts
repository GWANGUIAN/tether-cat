import {
  type AppSettings,
  appSettingsSchema,
  type SecretStore,
  type SettingsStore,
} from '@tethercat/core';

export function memorySecrets(): SecretStore & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    get: async (name) => values.get(name),
    set: async (name, value) => void values.set(name, value),
    delete: async (name) => void values.delete(name),
  };
}

export function memorySettings(initial: Partial<AppSettings> = {}): SettingsStore {
  let settings = appSettingsSchema.parse(initial);
  return {
    get: () => settings,
    update: (changes) => {
      settings = { ...settings, ...changes };
      return settings;
    },
  };
}
