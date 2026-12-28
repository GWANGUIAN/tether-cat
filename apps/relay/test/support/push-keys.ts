import {
  createDecipheriv,
  createECDH,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
} from 'node:crypto';

/** 시험할 때마다 새로 만드는 키입니다. 실제 키와 관계없습니다. */
export function createPushSecrets() {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const vapid = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = vapid.privateKey.export({ format: 'jwk' });
  return {
    vapidPublicKey: Buffer.concat([
      Buffer.of(4),
      Buffer.from(jwk.x ?? '', 'base64url'),
      Buffer.from(jwk.y ?? '', 'base64url'),
    ]).toString('base64url'),
    vars: {
      FCM_SERVICE_ACCOUNT: JSON.stringify({
        project_id: 'test-project',
        client_email: 'push@test-project.example',
        private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
      }),
      VAPID_PRIVATE_KEY: JSON.stringify(jwk),
      WEB_APP_URL: 'https://app.example.com/',
    },
  };
}

/** 푸시를 구독한 아이폰입니다. 받은 내용을 실제로 풀어 봅니다. */
export function createSubscription(endpoint = 'https://web.push.apple.com/QAbc-123') {
  const keys = createECDH('prime256v1');
  const publicKey = keys.generateKeys();
  const auth = randomBytes(16);
  return {
    target: {
      service: 'webpush' as const,
      endpoint,
      p256dh: publicKey.toString('base64url'),
      auth: auth.toString('base64url'),
    },
    decrypt: (body: Buffer): unknown => {
      const salt = body.subarray(0, 16);
      const sender = body.subarray(21, 86);
      const sealed = body.subarray(86);
      const info = Buffer.concat([Buffer.from('WebPush: info\0'), publicKey, sender]);
      const secret = Buffer.from(hkdfSync('sha256', keys.computeSecret(sender), auth, info, 32));
      const derive = (name: string, size: number) =>
        Buffer.from(hkdfSync('sha256', secret, salt, `Content-Encoding: ${name}\0`, size));
      const cipher = createDecipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12));
      cipher.setAuthTag(sealed.subarray(-16));
      const text = Buffer.concat([cipher.update(sealed.subarray(0, -16)), cipher.final()]);
      return JSON.parse(text.subarray(0, -1).toString('utf8'));
    },
  };
}
