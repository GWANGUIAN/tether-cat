import type { ApprovalDevice, ConnectorSummary } from '@tethercat/protocol';
import { t } from '../../messages/index.js';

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
      if (isAgain(method)) return t('connectors.reconnect');
      return ready.length === 1 ? t('connectors.connect') : method.name;
    }
    if (canUsePhone(method)) {
      if (isAgain(method)) return t('connectors.reconnect-on-phone');
      // 직접 로그인도 폰에서 할 수 있으면 두 버튼을 구분합니다.
      const isSecond = method.phoneSignIn === undefined && ready.filter(canUsePhone).length > 1;
      return isSecond ? t('connectors.connect-with-claude-ai') : t('connectors.connect-on-phone');
    }
    if (isAgain(method)) return t('connectors.reconnect-on-pc');
    return ready.length === 1
      ? t('connectors.connect-on-pc')
      : t('connectors.sign-in-directly-on-pc');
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
      ? t('connectors.preparing-connection')
      : t('connectors.connecting-sign-in-when-browser');
  }
  const { openOn, account, locked, signIn } = approval;
  const sameAccount =
    account === undefined ? '' : t('connectors.claude-account-on-your-pc', { account });
  if (signIn === 'code') {
    return openOn === 'phone'
      ? t('connectors.open-approval-page-enter-code')
      : t('connectors.we-asked-your-pc');
  }
  if (signIn === 'redirect') {
    return t('connectors.sign-in-and-allow-access');
  }
  if (openOn === 'phone') {
    return t('connectors.when-claude-ai-opens-tap', { sameAccount });
  }
  return locked
    ? t('connectors.your-pc-is-locked-unlock', { sameAccount })
    : t('connectors.we-asked-your-pc-to-open', { sameAccount });
}
