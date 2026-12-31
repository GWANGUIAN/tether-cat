import { z } from 'zod';
import { timestampSchema } from './ids.js';
import { tr } from '@tethercat/i18n';

/** 사용자가 등록해 두고 에이전트가 필요할 때 쓰는 자신의 정보입니다. */
export const myInfoItemSchema = z.enum(['name', 'phone', 'birthDate']);
export type MyInfoItem = z.infer<typeof myInfoItemSchema>;
export const MY_INFO_ITEMS = myInfoItemSchema.options;

export const myInfoLabels: Record<MyInfoItem, string> = {
  name: tr('이름', 'Name'),
  phone: tr('전화번호', 'Phone number'),
  birthDate: tr('생년월일', 'Date of birth'),
};

export const MAX_NAME_LENGTH = 50;

const readers: Record<MyInfoItem, (text: string, now: number) => string | undefined> = {
  name: readName,
  phone: readPhone,
  birthDate: readBirthDate,
};

/**
 * 사용자가 적은 값을 저장할 형식으로 바꿉니다. 전화번호는 `+821012345678`, 생년월일은
 * `1990-05-17`입니다. 쓸 수 없는 값이면 `undefined`입니다.
 */
export const readMyInfo = (item: MyInfoItem, text: string, now: number): string | undefined =>
  readers[item](text.normalize('NFKC').trim(), now);

function readName(text: string): string | undefined {
  const name = text.normalize('NFC').replace(/\s+/g, ' ');
  // 한 글자는 다른 글과 구별할 수 없어 밖으로 나가는지 확인하지 못합니다.
  return /^[\p{L}\p{M}][\p{L}\p{M} .'’-]+$/u.test(name) && name.length <= MAX_NAME_LENGTH
    ? name
    : undefined;
}

/** 휴대전화, 지역 번호, 인터넷 전화, 안심 번호입니다. */
const KOREAN =
  /^(010\d{8}|01[16789]\d{7,8}|02\d{7,8}|0(3[1-3]|4[1-4]|5[1-5]|6[1-4]|70)\d{7,8}|050\d{8,9})$/;

function readPhone(text: string): string | undefined {
  if (!/^\+?[\d\s().-]+$/.test(text)) return undefined;
  const digits = text.replace(/\D/g, '');
  const isInternational = text.startsWith('+') || digits.startsWith('00');
  const international = digits.replace(/^00/, '');
  if (isInternational && !international.startsWith('82')) {
    return /^[1-9]\d{7,14}$/.test(international) ? `+${international}` : undefined;
  }
  // `+82 (0)10`처럼 0을 남겨 적기도 합니다.
  const national = isInternational ? `0${international.slice(2).replace(/^0/, '')}` : digits;
  return KOREAN.test(national) ? `+82${national.slice(1)}` : undefined;
}

function readBirthDate(text: string, now: number): string | undefined {
  const match =
    /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?$/.exec(text) ??
    /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (!match) return undefined;
  const [year = 0, month = 0, day = 0] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  const isReal =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  if (!isReal || year < 1900 || date.getTime() > now) return undefined;
  return [String(year), ...[month, day].map((part) => String(part).padStart(2, '0'))].join('-');
}

/** `+821012345678`을 `010`, `1234`, `5678`로 나눕니다. 한국 번호가 아니면 `undefined`입니다. */
export function splitKoreanPhone(phone: string): [string, string, string] | undefined {
  if (!phone.startsWith('+82')) return undefined;
  const national = `0${phone.slice(3)}`;
  const [, prefix, middle, last] = /^(02|050\d|0\d{2})(\d{3,4})(\d{4})$/.exec(national) ?? [];
  return prefix !== undefined && middle !== undefined && last !== undefined
    ? [prefix, middle, last]
    : undefined;
}

/** 사람이 읽는 형식입니다. 예: `010-1234-5678`, `1990년 5월 17일` */
export function formatMyInfo(item: MyInfoItem, value: string): string {
  if (item === 'phone') return splitKoreanPhone(value)?.join('-') ?? value;
  if (item === 'birthDate') {
    const [year, month, day] = value.split('-').map(Number);
    return tr(
      `${year}년 ${month}월 ${day}일`,
      `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    );
  }
  return value;
}

/** 화면을 옆에서 봐도 알 수 없게 일부를 가립니다. 이름은 가리지 않습니다. */
export function maskMyInfo(item: MyInfoItem, value: string): string {
  if (item === 'phone') {
    const parts = splitKoreanPhone(value);
    return parts ? `${parts[0]}-••••-${parts[2]}` : `${value.slice(0, 3)}••••${value.slice(-3)}`;
  }
  return item === 'birthDate'
    ? tr(`${value.slice(0, 4)}년 ••월 ••일`, `${value.slice(0, 4)}-••-••`)
    : value;
}

const valueSchema = (item: MyInfoItem) =>
  z.string().refine((value) => readMyInfo(item, value, Date.now()) === value, {
    error: tr(
      `${myInfoLabels[item]}의 형식이 올바르지 않습니다.`,
      `${myInfoLabels[item]} isn’t in the right format.`,
    ),
  });

/** `readMyInfo`로 바꾼 값만 받습니다. */
export const myInfoValuesSchema = z.strictObject({
  name: valueSchema('name').optional(),
  phone: valueSchema('phone').optional(),
  birthDate: valueSchema('birthDate').optional(),
});
export type MyInfoValues = z.infer<typeof myInfoValuesSchema>;

export const myInfoUseSchema = z.object({
  ts: timestampSchema,
  items: z.array(myInfoItemSchema).min(1),
  /** 웹사이트에 입력했으면 그 도메인입니다. 없으면 에이전트가 값을 읽었습니다. */
  site: z.string().optional(),
});
export type MyInfoUse = z.infer<typeof myInfoUseSchema>;

/** `my_info.read`의 결과입니다. 폰은 화면을 여는 동안만 메모리에 두고 저장하지 않습니다. */
export const myInfoSchema = z.object({
  /** 끄면 값은 남지만 에이전트가 쓸 수 없습니다. */
  enabled: z.boolean(),
  values: myInfoValuesSchema,
  /** 묻지 않고 입력해도 되는 사이트입니다. */
  sites: z.array(z.string()),
  /** 최근 순서입니다. */
  uses: z.array(myInfoUseSchema),
});
export type MyInfo = z.infer<typeof myInfoSchema>;
