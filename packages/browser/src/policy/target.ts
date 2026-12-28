/** 누르거나 입력할 요소를 페이지에서 읽은 정보입니다. 모두 페이지가 정한 값이라 믿지 않습니다. */
export interface Target {
  kind: 'link' | 'button' | 'choice' | 'field' | 'frame' | 'other';
  /** 태그, 종류, `name`, `id`입니다. 승인한 뒤 다른 요소로 바뀌었는지 볼 때만 씁니다. */
  identity: string;
  /** 화면에 보이는 이름입니다. 없으면 빈 글입니다. */
  name: string;
  /** 링크가 여는 주소입니다. */
  href?: string;
  /** 탭이나 펼치기처럼 화면만 바꾸는 요소입니다. */
  isDisclosure: boolean;
  isSubmit: boolean;
  /** 여러 줄을 쓰는 칸입니다. */
  isMultiline: boolean;
  isSearch: boolean;
  isFile: boolean;
  /** 비밀번호, 인증번호, 카드 정보처럼 에이전트가 직접 쓰지 못하는 칸입니다. */
  isSensitive: boolean;
  /** 카드 정보나 계좌를 적는 칸입니다. */
  isPayment: boolean;
  form?: TargetForm;
}

export interface TargetForm {
  method: 'get' | 'post' | 'dialog';
  /** 보낼 주소입니다. */
  action: string;
  submitName: string;
  isSearch: boolean;
  hasPayment: boolean;
  hasPassword: boolean;
  fields: TargetField[];
}

export interface TargetField {
  label: string;
  /** 민감한 칸은 값 대신 `[가림]`입니다. */
  value: string;
  /** 사용자가 폰에서 직접 입력한 칸입니다. */
  isFromUser: boolean;
  /** 내 정보가 들었다고 표시한 칸이면 그 항목입니다. */
  myInfo?: string;
}
