import type { Unsubscribe } from '../platform.js';

const guard = () => history.pushState('guard', '');

/**
 * 화면 끝을 밀어 뒤로 가면 `listener`를 부릅니다. 앱의 화면은 주소로 나뉘지 않으므로, 기록을 하나
 * 더해 두고 뒤로 갈 때마다 다시 더합니다. 닫을 것이 없으면 앱에 그대로 있습니다.
 */
export function listenBackGesture(listener: () => boolean): Unsubscribe {
  if (history.state !== 'guard') guard();
  const goBack = () => {
    guard();
    listener();
  };
  window.addEventListener('popstate', goBack);
  return () => window.removeEventListener('popstate', goBack);
}
