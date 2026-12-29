import type { ApprovalDevice, ConnectorSummary } from '@tethercat/protocol';

export interface ConnectChoice {
  method: string;
  openOn: ApprovalDevice;
  label: string;
}

type Method = NonNullable<ConnectorSummary['methods']>[number];

const canUsePhone = ({ openOn = [] }: Method) => openOn.includes('phone');

/** 연결 버튼입니다. 폰에서 끝낼 수 있는 방식을 먼저 권하고, 다시 연결할 때는 쓰던 방식을 먼저 권합니다. */
export function connectChoices({ status, methods = [] }: ConnectorSummary): ConnectChoice[] {
  const ready = methods.filter((method) => method.ready);
  const isAgain = ({ active }: Method) => status === 'auth_required' && active;
  const rank = (method: Method) => (isAgain(method) ? 0 : canUsePhone(method) ? 1 : 2);
  const labelOf = (method: Method): string => {
    // 이전 버전의 PC는 어디에서 여는지 알려 주지 않습니다.
    if (method.openOn === undefined) {
      if (isAgain(method)) return '다시 연결';
      return ready.length === 1 ? '연결' : method.name;
    }
    if (canUsePhone(method)) return isAgain(method) ? '폰에서 다시 연결' : '폰에서 연결';
    if (isAgain(method)) return 'PC에서 다시 연결';
    return ready.length === 1 ? 'PC에서 연결' : 'PC에서 직접 로그인';
  };
  return ready
    .toSorted((a, b) => rank(a) - rank(b))
    .map((method) => ({
      method: method.id,
      openOn: canUsePhone(method) ? 'phone' : 'pc',
      label: labelOf(method),
    }));
}

export function waitingText({ name, approval, methods = [] }: ConnectorSummary): string {
  if (!approval) {
    return methods.some(({ openOn }) => openOn !== undefined)
      ? '연결을 준비하고 있어요.'
      : '연결하고 있어요. PC에 브라우저가 열리면 로그인해 주세요.';
  }
  const { openOn, account, locked } = approval;
  const sameAccount =
    account === undefined
      ? ''
      : ` PC에서 쓰는 Claude 계정은 ${account}예요. 브라우저에서도 이 계정으로 로그인해 주세요.`;
  if (openOn === 'phone') {
    return `claude.ai가 열리면 ${name}의 연결을 누르고 승인해 주세요.${sameAccount}`;
  }
  return locked
    ? `PC 화면이 잠겨 있어요. 잠금을 풀고 브라우저에서 승인해 주세요.${sameAccount}`
    : `PC의 브라우저에 승인 화면을 열어 달라고 했어요. 보이지 않으면 PC 앱의 연동 화면에서 "브라우저 다시 열기"를 눌러 주세요.${sameAccount}`;
}
