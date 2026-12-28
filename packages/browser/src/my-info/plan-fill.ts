import { splitName } from '@tethercat/core';
import { type MyInfoItem, myInfoLabels, splitKoreanPhone } from '@tethercat/protocol';

/** 값을 넣을 칸을 페이지에서 읽은 것입니다. */
export interface FieldHints {
  /** `input`의 종류입니다. 고르는 목록이면 `select`입니다. */
  type: string;
  /** 없으면 -1입니다. */
  maxLength: number;
  placeholder: string;
  /** 이름, 라벨, `autocomplete`처럼 칸을 설명하는 글입니다. */
  about: string;
  options: { label: string; value: string }[];
}

/** `texts`는 앞에서부터 넣어 보고, 칸이 받는 첫 형식을 씁니다. */
export type FieldPlan =
  { kind: 'text'; texts: [string, ...string[]] } | { kind: 'option'; index: number };

export type FillPlan = { fields: FieldPlan[] } | { problem: string };

/** 값의 한 부분입니다. `forms`는 이 부분을 적을 수 있는 형식입니다. */
interface Part {
  forms: [string, ...string[]];
  /** 목록에서 같은 항목인지 봅니다. */
  matches: (option: { label: string; value: string }) => boolean;
}

/** 값 하나를 칸의 수와 형식에 맞춰 나눕니다. `fields`는 화면에 보이는 순서입니다. */
export function planFill(item: MyInfoItem, value: string, fields: readonly FieldHints[]): FillPlan {
  const parts = partsOf(item, value, fields);
  if (parts?.length !== fields.length) {
    return {
      problem: `${myInfoLabels[item]}을(를) 칸 ${fields.length}개에 나눠 적을 수 없습니다. 칸을 다시 확인하세요.`,
    };
  }
  const plans: FieldPlan[] = [];
  for (const [index, field] of fields.entries()) {
    const part = parts[index];
    const plan = part && planField(part, field);
    if (!plan) {
      return { problem: `${myInfoLabels[item]}에 맞는 항목이 목록에 없거나 칸이 너무 짧습니다.` };
    }
    plans.push(plan);
  }
  return { fields: plans };
}

function planField({ forms, matches }: Part, field: FieldHints): FieldPlan | undefined {
  if (field.type === 'select') {
    const index = field.options.findIndex(matches);
    return index === -1 ? undefined : { kind: 'option', index };
  }
  const fitting = forms.filter((form) => field.maxLength < 0 || form.length <= field.maxLength);
  const [first, ...rest] = fitting.toSorted(
    (a, b) => Number(isLikeExample(b, field)) - Number(isLikeExample(a, field)),
  );
  return first === undefined ? undefined : { kind: 'text', texts: [first, ...rest] };
}

/** `010-0000-0000`, `YYYY.MM.DD`처럼 칸에 적힌 예시와 모양이 같습니다. */
function isLikeExample(form: string, { placeholder, about }: FieldHints): boolean {
  const shape = form.replace(/\d/g, '0');
  const example = `${placeholder} ${about}`.normalize('NFKC').replace(/[\dymdx*#○●_]/gi, '0');
  const pattern = shape.replace(/[.+()/]/g, '\\$&');
  return new RegExp(`(?<!0)${pattern}(?!0)`).test(example);
}

const digitsOf = (text: string) => text.replace(/\D/g, '');

const plain = (...forms: [string, ...string[]]): Part => ({
  forms,
  matches: ({ label, value }) => forms.some((form) => form === label.trim() || form === value),
});

function partsOf(
  item: MyInfoItem,
  value: string,
  fields: readonly FieldHints[],
): Part[] | undefined {
  switch (item) {
    case 'name':
      return nameParts(value, fields);
    case 'phone':
      return phoneParts(value, fields);
    case 'birthDate':
      return birthDateParts(value, fields);
  }
}

function nameParts(name: string, fields: readonly FieldHints[]): Part[] | undefined {
  if (fields.length === 1) return [plain(name)];
  const split = splitName(name);
  if (fields.length !== 2 || !split) return undefined;
  const isGivenFirst = /given|first|fname|(?<!성.{0,3})이름|^명$/i.test(fields[0]?.about ?? '');
  const isFamilyFirst = /family|last|lname|surname|성/i.test(fields[0]?.about ?? '');
  const family = plain(split.family);
  const given = plain(split.given);
  return isGivenFirst && !isFamilyFirst ? [given, family] : [family, given];
}

const NO_HYPHEN = /숫자만|[-'"“‘(하이픈\s]*(없이|빼고|제외)|without|digits only|numbers only/i;

function phoneParts(phone: string, fields: readonly FieldHints[]): Part[] | undefined {
  const korean = splitKoreanPhone(phone);
  const [first] = fields;
  if (!korean) return fields.length === 1 ? [plain(phone, phone.slice(1))] : undefined;
  const [prefix, middle, last] = korean;
  const digits = korean.join('');
  const country: Part = {
    forms: ['+82', '82'],
    matches: ({ label, value }) =>
      /(^|\D)82(\D|$)/.test(`${label} ${value}`) ||
      /^kor?$/i.test(value) ||
      /대한민국|south korea|korea, republic/i.test(label),
  };
  const rest = [prefix, middle, last].map((part) => plain(part));
  const isCountry =
    first !== undefined &&
    (first.type === 'select'
      ? first.options.some(country.matches)
      : /국가|country|calling/i.test(first.about));
  if (isCountry && fields.length > 1) {
    if (fields.length === 2) return [country, whole(fields[1])];
    return fields.length === 4 ? [country, ...rest] : undefined;
  }
  switch (fields.length) {
    case 1:
      return [whole(first)];
    case 2:
      return [plain(prefix), plain(`${middle}${last}`, `${middle}-${last}`)];
    case 3:
      return rest;
    default:
      return undefined;
  }

  function whole(field: FieldHints | undefined): Part {
    const hyphened = korean?.join('-') ?? digits;
    const international = `+82 ${prefix.slice(1)}-${middle}-${last}`;
    const forms: [string, ...string[]] = NO_HYPHEN.test(
      `${field?.about ?? ''} ${field?.placeholder ?? ''}`,
    )
      ? [digits]
      : [digits, hyphened, hyphened.replaceAll('-', ' '), phone, international];
    return { ...plain(...forms), matches: ({ label }) => digitsOf(label) === digits };
  }
}

const ENGLISH_MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

type DatePart = 'year' | 'month' | 'day';

function birthDateParts(date: string, fields: readonly FieldHints[]): Part[] | undefined {
  const [year = '', month = '', day = ''] = date.split('-');
  const short = year.slice(2);
  if (fields.length === 1) {
    // 날짜를 고르는 칸은 화면의 표시와 관계없이 이 형식만 받습니다.
    if (fields[0]?.type === 'date') return [plain(date)];
    const about = `${fields[0]?.about ?? ''} ${fields[0]?.placeholder ?? ''}`;
    const six = `${short}${month}${day}`;
    const eight = `${year}${month}${day}`;
    if (/6 ?자리/.test(about)) return [plain(six)];
    if (/8 ?자리/.test(about) || NO_HYPHEN.test(about)) return [plain(eight, six)];
    const eastern = ['-', '.', '/'].map((mark) => [year, month, day].join(mark));
    // 일이 먼저라고 적혀 있지 않으면 월을 먼저 적습니다.
    const order = /dd[-./ ]*mm/i.test(about) ? [day, month, year] : [month, day, year];
    const western = ['/', '-', '.'].map((mark) => order.join(mark));
    return [plain(date, ...eastern, eight, six, ...western)];
  }
  if (fields.length !== 3) return undefined;
  const parts: Record<DatePart, Part> = {
    year: numbered(year, short, '년'),
    month: numbered(month, String(Number(month)), '월'),
    day: numbered(day, String(Number(day)), '일'),
  };
  const monthName = ENGLISH_MONTHS[Number(month) - 1] ?? '';
  const isNumber = parts.month.matches;
  parts.month.matches = (option) =>
    isNumber(option) || option.label.trim().toLowerCase().startsWith(monthName);
  return dateOrder(fields).map((part) => parts[part]);
}

const numbered = (long: string, short: string, unit: string): Part => ({
  forms: [long, short],
  matches: ({ label }) => {
    const text = label.normalize('NFKC').replace(/\s/g, '');
    return [long, short].some((form) => text === form || text === `${form}${unit}`);
  },
});

const DATE_HINTS: readonly [DatePart, RegExp][] = [
  ['year', /year|yyyy|(?<!생)년(?!월)|\byy\b/i],
  ['month', /month|\bmm\b|(?<!년)월(?!일)/i],
  ['day', /\bday\b|_day|day$|\bdd\b|(?<![생월])일/i],
];

/** 칸의 설명과 목록을 보고 연, 월, 일의 순서를 찾습니다. 알 수 없으면 연, 월, 일입니다. */
function dateOrder(fields: readonly FieldHints[]): DatePart[] {
  const found = fields.map((field): DatePart | undefined => {
    const text = `${field.about} ${field.placeholder}`;
    const hinted = DATE_HINTS.filter(([, pattern]) => pattern.test(text));
    if (hinted.length === 1) return hinted[0]?.[0];
    const count = field.options.filter(({ label }) => /\d/.test(label)).length;
    if (count > 31) return 'year';
    if (count >= 28) return 'day';
    if (count === 12) return 'month';
    return field.maxLength === 4 ? 'year' : undefined;
  });
  const isComplete = new Set(found).size === 3 && !found.includes(undefined);
  if (isComplete) return found.flatMap((part) => (part === undefined ? [] : [part]));
  // 연도가 마지막이면 월, 일, 연도로 적는 양식입니다.
  return found[2] === 'year' ? ['month', 'day', 'year'] : ['year', 'month', 'day'];
}
