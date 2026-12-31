import { Banner, Button } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import type { AppState, PageId } from '../../../shared/app-state.js';
import { connectionSummary } from '../../../shared/connection-summary.js';
import { openSettings } from '../../lib/navigation.js';
import { t } from '../../../messages/index.js';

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
      title: t('chat.sign-in-to-claude-to-start'),
      action: t('chat.sign-in'),
      page,
    };
  }
  if (status === 'unavailable') {
    return {
      title: t('chat.couldnt-run-claude'),
      action: t('chat.check'),
      page,
    };
  }
  if (state.restoreNotice) {
    return {
      title: t('chat.backup-restored-few-things-need'),
      action: t('chat.check'),
      page,
    };
  }
  const detail = t('chat.you-can-still-use');
  if (isOffline) {
    return {
      title: t('chat.disconnected-from-relay-server'),
      detail,
      action: t('chat.view-status'),
      page,
    };
  }
  const { level, text } = connectionSummary(state);
  return level === 'attention'
    ? {
        title: t('chat.not-available-from-your-phone', { text }),
        detail,
        action: t('chat.fix'),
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
