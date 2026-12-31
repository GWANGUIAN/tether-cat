import { tr } from '@tethercat/i18n';
import type { ApprovalDevice, ConnectorSummary } from '@tethercat/protocol';

export interface ConnectChoice {
  method: string;
  openOn: ApprovalDevice;
  label: string;
}

type Method = NonNullable<ConnectorSummary['methods']>[number];

/**
 * 연결 버튼입니다. 폰에서 끝낼 수 있는 방식을 먼저 권하고, 다시 연결할 때는 쓰던 방식을 먼저 권합니다.
 * `canReceive`는 브라우저에서 로그인한 답을 이 앱이 받을 수 있는지입니다.
 */
export function connectChoices(
  { status, methods = [] }: ConnectorSummary,
  canReceive: boolean,
): ConnectChoice[] {
  const canUsePhone = ({ openOn = [], phoneSignIn }: Method) =>
    openOn.includes('phone') ||
    phoneSignIn === 'code' ||
    (phoneSignIn === 'redirect' && canReceive);
  const ready = methods.filter((method) => method.ready);
  const isAgain = ({ active }: Method) => status === 'auth_required' && active;
  const rank = (method: Method) => (isAgain(method) ? 0 : canUsePhone(method) ? 1 : 2);
  const labelOf = (method: Method): string => {
    // 이전 버전의 PC는 어디에서 여는지 알려 주지 않습니다.
    if (method.openOn === undefined) {
      if (isAgain(method)) return tr('다시 연결', 'Reconnect');
      return ready.length === 1 ? tr('연결', 'Connect') : method.name;
    }
    if (canUsePhone(method)) {
      if (isAgain(method)) return tr('폰에서 다시 연결', 'Reconnect on phone');
      // 직접 로그인도 폰에서 할 수 있으면 두 버튼을 구분합니다.
      const isSecond = method.phoneSignIn === undefined && ready.filter(canUsePhone).length > 1;
      return isSecond
        ? tr('claude.ai로 연결', 'Connect with claude.ai')
        : tr('폰에서 연결', 'Connect on phone');
    }
    if (isAgain(method)) return tr('PC에서 다시 연결', 'Reconnect on PC');
    return ready.length === 1
      ? tr('PC에서 연결', 'Connect on PC')
      : tr('PC에서 직접 로그인', 'Sign in directly on PC');
  };
  return ready
    .toSorted((a, b) => rank(a) - rank(b))
    .map((method) => ({
      method: method.id,
      openOn: canUsePhone(method) ? 'phone' : 'pc',
      label: labelOf(method),
    }));
}

export function waitingText({ approval, methods = [] }: ConnectorSummary): string {
  if (!approval) {
    return methods.some(({ openOn }) => openOn !== undefined)
      ? tr('연결을 준비하고 있어요.', 'Preparing the connection.')
      : tr(
          '연결하고 있어요. PC에 브라우저가 열리면 로그인해 주세요.',
          'Connecting. Sign in when the browser opens on your PC.',
        );
  }
  const { openOn, account, locked, signIn } = approval;
  const sameAccount =
    account === undefined
      ? ''
      : tr(
          ` PC에서 쓰는 Claude 계정은 ${account}이에요. 브라우저에서도 이 계정으로 로그인해 주세요.`,
          ` The Claude account on your PC is ${account}. Sign in with this account in the browser too.`,
        );
  if (signIn === 'code') {
    return openOn === 'phone'
      ? tr(
          '승인 화면을 열고 아래 코드를 넣은 뒤 허용해 주세요. 내가 시작한 연결의 코드만 넣어야 해요.',
          'Open the approval page, enter the code below and allow access. Only enter codes from a connection you started.',
        )
      : tr(
          'PC의 브라우저에 승인 화면을 열어 달라고 했어요. PC 앱의 연동 화면에 보이는 코드를 넣어 주세요.',
          'We asked your PC to open the approval page in its browser. Enter the code shown on the Connectors screen in the PC app.',
        );
  }
  if (signIn === 'redirect') {
    return tr(
      '승인 화면에서 로그인하고 허용하면 앱으로 돌아와 연결을 마쳐요.',
      'Sign in and allow access on the approval page. You’ll come back to the app to finish connecting.',
    );
  }
  if (openOn === 'phone') {
    return tr(
      `claude.ai가 열리면 맨 위에 있는 서비스의 연결을 누르고 승인해 주세요.${sameAccount}`,
      `When claude.ai opens, tap Connect on the service at the top and approve it.${sameAccount}`,
    );
  }
  return locked
    ? tr(
        `PC 화면이 잠겨 있어요. 잠금을 풀고 브라우저에서 승인해 주세요.${sameAccount}`,
        `Your PC is locked. Unlock it and approve in the browser.${sameAccount}`,
      )
    : tr(
        `PC의 브라우저에 승인 화면을 열어 달라고 했어요. 보이지 않으면 PC 앱의 연동 화면에서 "브라우저 다시 열기"를 눌러 주세요.${sameAccount}`,
        `We asked your PC to open the approval page in its browser. If you don’t see it, click “Open browser again” on the Connectors screen in the PC app.${sameAccount}`,
      );
}
