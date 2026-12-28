import { concatBytes, utf8ToBytes } from './bytes.js';
import { LinkSecurityError } from './security-error.js';

// Node, 브라우저, Workers에 모두 있는 기능만 선언합니다.
declare class TextDecoder {
  decode(bytes: Uint8Array): string;
}

const HEADER_BYTES = 5;

/**
 * 메시지를 `[바이너리 여부 1바이트][JSON 길이 4바이트][JSON][바이너리]`로 바꿉니다. 바이너리는
 * `data` 필드이며 Base64로 바꾸지 않아 파일 조각의 크기가 늘어나지 않습니다.
 */
export function encodeMessage(message: object): Uint8Array {
  const data = 'data' in message ? message.data : undefined;
  const isBinary = data instanceof Uint8Array;
  const json = utf8ToBytes(JSON.stringify(isBinary ? { ...message, data: undefined } : message));
  const header = new Uint8Array(HEADER_BYTES);
  header[0] = isBinary ? 1 : 0;
  new DataView(header.buffer).setUint32(1, json.length);
  return concatBytes(header, json, isBinary ? data : new Uint8Array());
}

/** 결과는 아직 검증하지 않은 값입니다. zod 스키마로 확인하고 씁니다. */
export function decodeMessage(bytes: Uint8Array): object {
  if (bytes.length < HEADER_BYTES) throw new LinkSecurityError('malformed');
  const jsonLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(1);
  const jsonEnd = HEADER_BYTES + jsonLength;
  if (jsonEnd > bytes.length) throw new LinkSecurityError('malformed');
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes.subarray(HEADER_BYTES, jsonEnd)));
  } catch {
    // JSON 오류 문구에는 받은 내용의 일부가 들어가므로 전달하지 않습니다.
    throw new LinkSecurityError('malformed');
  }
  if (typeof value !== 'object' || value === null) throw new LinkSecurityError('malformed');
  return bytes[0] === 1 ? { ...value, data: bytes.slice(jsonEnd) } : value;
}
