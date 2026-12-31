import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DEFAULT_LANGUAGE, type Language, languageSchema } from '@tethercat/protocol/language';
import { z } from 'zod';

const languageFileSchema = z.object({ language: languageSchema });

/** 고른 적이 없거나 읽을 수 없으면 한국어입니다. */
export function loadLanguage(file: string): Language {
  try {
    return languageFileSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).language;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function saveLanguage(file: string, language: Language): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ language }));
}
