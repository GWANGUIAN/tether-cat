/** 새 버전을 확인하는 가장 짧은 간격입니다. 앱을 다시 열 때 확인합니다. */
const CHECK_INTERVAL_MS = 30 * 60_000;
const ACTIVATE_TIMEOUT_MS = 3000;

let isBusy = false;

/** 채팅을 보거나 작업이 진행 중이면 새 버전을 적용하지 않습니다. */
export function setBusy(busy: boolean): void {
  isBusy = busy;
}

/** 받아 둔 새 버전이 있으면 적용하고 다시 엽니다. 화면을 그리기 전에 부릅니다. */
export async function applyUpdateAtLaunch(): Promise<boolean> {
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (!registration?.waiting) return false;
  return activateAndReload(registration.waiting);
}

/** 오프라인에서도 열리게 하고, 새 버전은 앱을 내렸을 때 적용합니다. */
export function startUpdates(): void {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return;
  serviceWorker.register('/sw.js', { type: 'module', updateViaCache: 'none' }).then(
    (registration) => {
      let checkedAt = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (registration.waiting && isIdle()) void activateAndReload(registration.waiting);
        } else if (Date.now() - checkedAt > CHECK_INTERVAL_MS) {
          checkedAt = Date.now();
          // 끊겨 있으면 다음에 열 때 다시 확인합니다.
          registration.update().catch(() => {});
        }
      });
    },
    // 저장 공간이 부족하면 등록하지 못합니다. 연결돼 있을 때는 그대로 쓸 수 있습니다.
    () => {},
  );
}

/** 입력하던 값이나 열어 둔 창이 있으면 다음 기회에 적용합니다. */
export function isIdle(): boolean {
  if (isBusy || document.querySelector('dialog, [role="dialog"], [role="alertdialog"]'))
    return false;
  const inputs = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input:not([type="radio"], [type="checkbox"]), textarea',
  );
  return [...inputs].every((input) => input.value === '' && input !== document.activeElement);
}

async function activateAndReload(waiting: ServiceWorker): Promise<boolean> {
  const activated = new Promise<boolean>((resolve) => {
    navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), {
      once: true,
    });
    setTimeout(() => resolve(false), ACTIVATE_TIMEOUT_MS);
  });
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- 창이 아니라 서비스 워커에 보냅니다.
  waiting.postMessage('apply-update');
  if (!(await activated)) return false;
  window.location.reload();
  return true;
}
