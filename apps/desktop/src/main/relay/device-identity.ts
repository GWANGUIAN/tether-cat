import type { SecretStore } from '@tethercat/core';
import type { DeviceIdentity } from '@tethercat/link';
import { z } from 'zod';

const keySchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/)
  .transform((hex) => Uint8Array.from(Buffer.from(hex, 'hex')));
const keyPairSchema = z.object({ publicKey: keySchema, secretKey: keySchema });

const identitySchema = z.object({
  deviceId: z.uuid(),
  name: z.string(),
  linkKeys: keyPairSchema,
  signingKeys: keyPairSchema,
});

export async function loadIdentity(secrets: SecretStore): Promise<DeviceIdentity | undefined> {
  const saved = await secrets.get('device-identity');
  return saved === undefined ? undefined : identitySchema.parse(JSON.parse(saved));
}

export async function saveIdentity(secrets: SecretStore, identity: DeviceIdentity): Promise<void> {
  await secrets.set(
    'device-identity',
    JSON.stringify(identity, (_key, value: unknown) =>
      value instanceof Uint8Array ? Buffer.from(value).toString('hex') : value,
    ),
  );
}
