import { registerPlugin } from '@capacitor/core';
import type { LocalFile } from '../platform.js';

/** `FilesPlugin.java`입니다. */
interface FilesPlugin {
  /** 앱의 임시 폴더에 이어 씁니다. `start`면 새로 씁니다. */
  write(options: { name: string; data: string; start: boolean }): Promise<void>;
  save(options: { name: string; mime: string }): Promise<{ saved: boolean }>;
  share(options: { name: string; mime: string }): Promise<void>;
}

const Files = registerPlugin<FilesPlugin>('Files');

/** 한 번에 넘기면 큰 파일에서 메모리가 부족할 수 있습니다. base64가 끊기지 않게 3의 배수로 자릅니다. */
const CHUNK_BYTES = 3 * 256 * 1024;

export async function saveFile(file: LocalFile): Promise<boolean> {
  await write(file);
  return (await Files.save({ name: file.name, mime: file.mime })).saved;
}

export async function shareFile(file: LocalFile): Promise<void> {
  await write(file);
  await Files.share({ name: file.name, mime: file.mime });
}

async function write({ name, data }: LocalFile): Promise<void> {
  let offset = 0;
  // 빈 파일도 한 번은 써야 만들어집니다.
  do {
    const chunk = data.subarray(offset, offset + CHUNK_BYTES);
    await Files.write({ name, data: toBase64(chunk), start: offset === 0 });
    offset += CHUNK_BYTES;
  } while (offset < data.length);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
