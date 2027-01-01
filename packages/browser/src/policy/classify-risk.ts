import type { Risk } from '@tethercat/protocol';
import type { Target, TargetForm } from './target.js';

/** 영어는 단어 단위로, 띄어 쓰지 않는 한국어는 글자가 들어 있는지로 찾습니다. */
const RISK_WORDS: readonly [Risk, RegExp][] = [
  // `주문 취소`를 결제로 보지 않게 가장 먼저 봅니다.
  ['delete', /(주문|결제|구독|예약|예매|신청) ?(취소|해지)/],
  [
    'payment',
    /\b(pay|payment|buy|purchase|check ?out|(place|confirm|complete|submit)( your| my)? order|order now|donate|subscribe|start( my| your)?( free)? (trial|membership)|upgrade|top ?up|transfer|withdraw|deposit|send money|book now|reserve|rent now|bid)\b|결제|구매|구입|주문|송금|이체|입금|출금|충전|후원|기부|구독|유료|예약|예매|입찰|바로 ?사기/,
  ],
  [
    'delete',
    /\b(delete|remove|erase|destroy|discard|trash|wipe|clear all|empty|deactivate|terminate|revoke|unsubscribe|reset|(cancel|close)( my| your| this)? (order|subscription|account|membership|booking|reservation|plan))\b|삭제|제거|지우|지움|탈퇴|해지|비우|파기|초기화|휴지통/,
  ],
  [
    'publish',
    /\b(publish|post|repost|share|tweet|retweet|comment|reply|upload|go live|broadcast|release|like|follow|vote|review)\b|게시|등록|올리기|업로드|공유|댓글|답글|발행|공개|리뷰|후기|투표|좋아요|팔로우/,
  ],
  [
    'send',
    /\b(send|submit|apply|invite|e-?mail|message|request|sign ?up|register|join|create( an?| my| your)? account|agree|accept|approve|authorize|allow|grant)\b|전송|보내|발송|제출|신청|문의|초대|접수|회원 ?가입|가입|동의|승인|허용|위임/,
  ],
];

const riskWord = (text: string): Risk | undefined =>
  RISK_WORDS.find(([, pattern]) => pattern.test(text))?.[0];

/** 이름 전체가 이 말일 때만 화면을 옮기거나 여닫는 버튼으로 봅니다. */
const HARMLESS =
  /^((view|show|see|load|read) ?(more|all|less|details)?|more|menu|open( menu)?|close( menu| dialog)?|dismiss|cancel|back|go back|next( page| slide)?|prev(ious)?( page| slide)?|search|filters?|sort|expand|collapse|refresh|play|pause|mute|zoom (in|out)|print|skip|home|help|settings|edit|new|(add|new) (note|item|row|task)|compose|write|add to (cart|bag|basket)|(reject|decline|deny)( all)?( cookies)?|(only |use )?(necessary|essential)( cookies)?( only)?|더 ?보기|전체 ?보기|상세 ?보기|자세히( 보기)?|메뉴( 열기| 닫기)?|열기|닫기|취소|뒤로|다음|이전|처음|마지막|검색|필터|정렬|펼치기|접기|새로 ?고침|재생|일시 ?정지|건너뛰기|홈|도움말|설정|수정|편집|글쓰기|작성|새 ?글|새 ?노트|장바구니( ?에)?( 담기)?|거부|모두 거부|필수만( 허용)?|\d{1,4}|[<>«»‹›←→×✕✖]+)$/;

/** 로그인을 이어 가는 버튼입니다. 사용자가 폰에서 값을 넣어 로그인에 동의한 폼에서만 씁니다. */
const LOGIN =
  /^((log|sign) ?(in|on)( .{0,30})?|continue|next|submit|confirm|verify( .{0,30})?|(send|get|request|resend)( me)?( an?| the| my)?( otp| verification| security| one-time| login)*( code| otp| pin| link)|enter|로그인( ?하기)?|계속( ?하기)?|다음|확인|인증( ?하기)?|인증 ?(번호|코드|메일) ?(받기|발송|전송|보내기|요청|확인)|입장)$/;

/** 열기만 해도 무언가 바꿀 수 있는 주소입니다. */
const PATH_RISK: readonly [Risk, RegExp][] = [
  ['delete', /[/=_-](delete|remove|destroy|unsubscribe|deactivate|cancel|revoke)([/?&#=_.-]|$)/i],
  ['publish', /[/=](publish|vote|follow|like)([/?&#.]|$)/i],
  ['send', /[/=](approve|accept|confirm|authorize|invite)([/?&#.]|$)/i],
];

const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{Cf}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** 글꼴 아이콘과 문장 부호를 빼고 이름만 봅니다. */
const bare = (text: string) =>
  normalize(text)
    .replace(/[\p{Co}\p{Extended_Pictographic}\ufe0f]/gu, '')
    .replace(/^[\s.!…:*]+|[\s.!…:*]+$/g, '');

export function classifyUrl(url: string): Risk | 'none' {
  if (!URL.canParse(url)) return 'unknown';
  const { pathname, search } = new URL(url);
  const path = `${pathname}${search}`;
  return PATH_RISK.find(([, pattern]) => pattern.test(path))?.[0] ?? 'none';
}

/** 폼을 보내는 동작입니다. `name`은 누를 버튼의 이름입니다. */
function classifyForm(form: TargetForm, name: string): Risk | 'none' {
  if (form.hasPayment) return 'payment';
  const word = riskWord(normalize(name));
  if (word === 'payment' || word === 'delete') return word;
  const filled = form.fields.filter(({ value }) => value !== '');
  const isLogin =
    LOGIN.test(bare(name)) && filled.length > 0 && filled.every(({ isFromUser }) => isFromUser);
  if (isLogin) return 'none';
  if (word) return word;
  if (form.method === 'post') return 'send';
  if (form.isSearch) return 'none';
  return ordinary(name);
}

/** 이름에 위험한 말이 없는 버튼입니다. 이름이 없으면 무엇을 하는지 짐작할 수 없습니다. */
const ordinary = (name: string): Risk => (bare(name) === '' ? 'unknown' : 'interact');

/**
 * 누르면 생길 일을 짐작합니다. 페이지가 이름을 속일 수 있어 완벽하지 않습니다. 화면만 바꾼다고 볼 근거가
 * 없으면, 이름에 따라 평범한 버튼(`interact`)이나 `unknown`으로 둡니다. 남은 한계는 ADR 0011과 0030에
 * 있습니다.
 */
export function classifyClick(target: Target): Risk | 'none' {
  const name = normalize(target.name);
  switch (target.kind) {
    case 'field':
      return 'none';
    case 'frame':
      return 'unknown';
    case 'choice':
      return riskWord(name) ?? 'none';
    case 'link': {
      const byUrl = classifyUrl(target.href ?? '');
      if (byUrl !== 'none') return byUrl;
      // 기사 제목 같은 긴 링크는 단어가 들어 있어도 여는 것뿐입니다. 버튼처럼 짧은 이름만 봅니다.
      return (name.length <= 20 ? riskWord(name) : undefined) ?? 'none';
    }
    case 'button':
    case 'other': {
      if (target.isSubmit && target.form) return classifyForm(target.form, target.name);
      if (HARMLESS.test(bare(name))) return 'none';
      const word = riskWord(name);
      if (word) return word;
      if (target.isDisclosure || target.isSearch) return 'none';
      // 버튼이 아닌 로그인 버튼도 많습니다. 사용자가 값을 넣은 폼 안에 있을 때만 봅니다.
      if (target.form && classifyForm(target.form, target.name) === 'none') return 'none';
      return ordinary(name);
    }
  }
}

/** 초점이 있는 요소에서 `Enter`나 `Space`를 누르는 일입니다. */
export function classifyKey(key: 'Enter' | 'Space', target: Target | undefined): Risk | 'none' {
  if (!target) return key === 'Space' ? 'none' : 'unknown';
  if (target.kind !== 'field') return classifyClick(target);
  if (key === 'Space') return 'none';
  // 대화창은 여러 줄 칸에서도 `Enter`로 보냅니다.
  if (target.isMultiline) return 'send';
  if (target.form) {
    const risk = classifyForm(target.form, target.form.submitName);
    const isUnclear = risk === 'unknown' || risk === 'interact';
    return isUnclear && target.isSearch ? 'none' : risk;
  }
  return target.isSearch ? 'none' : 'send';
}

/** 페이지가 띄운 확인 창의 글입니다. */
export const classifyDialog = (message: string): Risk => riskWord(normalize(message)) ?? 'unknown';
