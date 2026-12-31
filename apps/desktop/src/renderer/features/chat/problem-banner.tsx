import { tr } from '@tethercat/protocol';
import { Banner, Button } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import type { AppState, PageId } from '../../../shared/app-state.js';
import { connectionSummary } from '../../../shared/connection-summary.js';
import { openSettings } from '../../lib/navigation.js';

/** 잠깐 끊긴 것은 알리지 않습니다. */
const OFFLINE_MS = 5000;

interface Problem {
  title: string;
  detail?: string;
  action: string;
  page: PageId;
}

/** 대화 위에서 해결할 일을 알리고, 누르면 그 화면을 엽니다. */
export function ProblemBanner({ state }: { state: AppState }) {
  const isOffline = useDelayed(state.relay.status === 'disconnected', OFFLINE_MS);
  const problem = findProblem(state, isOffline);
  if (!problem) return null;
  return (
    <output className="mx-auto block w-full max-w-190 px-5 pb-2">
      <Banner
        tone="accent"
        title={problem.title}
        action={
          <Button size="sm" variant="secondary" onClick={() => openSettings(problem.page)}>
            {problem.action}
          </Button>
        }
      >
        {problem.detail}
      </Banner>
    </output>
  );
}

function findProblem(state: AppState, isOffline: boolean): Problem | undefined {
  const page = 'status';
  const { status } = state.claude.account;
  if (status === 'signed_out') {
    return {
      title: tr('Claude에 로그인해야 작업할 수 있어요', 'Sign in to Claude to start working'),
      action: tr('로그인하기', 'Sign in'),
      page,
    };
  }
  if (status === 'unavailable') {
    return {
      title: tr('Claude를 실행하지 못했어요', 'Couldn’t run Claude'),
      action: tr('확인하기', 'Check'),
      page,
    };
  }
  if (state.restoreNotice) {
    return {
      title: tr(
        '백업으로 되돌렸어요. 다시 할 일이 있어요',
        'Backup restored. A few things need your attention',
      ),
      action: tr('확인하기', 'Check'),
      page,
    };
  }
  const detail = tr('이 PC에서는 그대로 쓸 수 있어요.', 'You can still use it on this PC.');
  if (isOffline) {
    return {
      title: tr(
        '중계 서버와 끊겨 폰에서는 쓸 수 없어요',
        'Disconnected from the relay server, so phones can’t use this PC',
      ),
      detail,
      action: tr('상태 보기', 'View status'),
      page,
    };
  }
  const { level, text } = connectionSummary(state);
  return level === 'attention'
    ? {
        title: tr(`폰에서 쓸 수 없어요: ${text}`, `Not available from your phone: ${text}`),
        detail,
        action: tr('해결하기', 'Fix'),
        page,
      }
    : undefined;
}

function useDelayed(isOn: boolean, delay: number): boolean {
  const [isLate, setIsLate] = useState(false);
  useEffect(() => {
    if (!isOn) return undefined;
    const timer = setTimeout(() => setIsLate(true), delay);
    return () => {
      clearTimeout(timer);
      setIsLate(false);
    };
  }, [isOn, delay]);
  return isLate;
}
