import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { Banner, Button, Spinner } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { appName } from '../../lib/app-name.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

const endedMessages = {
  cancelled: { tone: 'neutral', title: '로그인을 취소했습니다.' },
  timed_out: { tone: 'accent', title: '시간이 지나 로그인을 멈췄습니다. 다시 시도해 주세요.' },
  failed: { tone: 'danger', title: '로그인하지 못했습니다. 다시 시도해 주세요.' },
} as const;

/** 로그인 버튼과 진행 상태입니다. 로그인은 공식 Claude 프로그램과 브라우저에서 이루어집니다. */
export function ClaudeLogin({ claude, app }: Pick<AppState, 'claude' | 'app'>) {
  const words = platformWords[app.platform];
  const login = useAction((mode: 'browser' | 'console') => unwrap(desktop.loginClaude({ mode })));
  const cancel = useAction(() => unwrap(desktop.cancelClaudeLogin()));
  const refresh = useAction(() => unwrap(desktop.refreshClaude()));

  if (claude.account.status === 'unavailable') {
    return (
      <Banner
        tone="danger"
        title="Claude를 실행하지 못했습니다"
        action={
          <Button variant="secondary" size="sm" loading={refresh.pending} onClick={refresh.run}>
            다시 확인
          </Button>
        }
      >
        {words.claudeBlocked} 계속되면 앱을 다시 설치해 주세요.
      </Banner>
    );
  }

  if (claude.login.phase === 'running') {
    const inConsole = claude.login.mode === 'console';
    return (
      <div className="squircle flex flex-col gap-4 rounded-card bg-surface p-5">
        <output className="flex items-center gap-3">
          <Spinner size="md" />
          <div>
            <p className="text-label font-semibold">
              {inConsole
                ? `${words.loginWindow}에서 로그인해 주세요`
                : '브라우저에서 로그인해 주세요'}
            </p>
            <p className="text-caption text-text-muted">
              {inConsole
                ? '창에 나온 주소를 브라우저에서 열고, 받은 코드를 그 창에 붙여 넣으세요.'
                : '로그인을 마치면 이 화면이 저절로 바뀝니다.'}
            </p>
          </div>
        </output>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={login.pending}
            onClick={() => login.run('browser')}
          >
            브라우저 다시 열기
          </Button>
          {!inConsole && (
            <Button variant="ghost" size="sm" onClick={() => login.run('console')}>
              안 열려요
            </Button>
          )}
          <Button variant="ghost" size="sm" loading={cancel.pending} onClick={cancel.run}>
            취소
          </Button>
        </div>
      </div>
    );
  }

  const ended =
    claude.login.phase === 'ended' && claude.login.result !== 'succeeded'
      ? endedMessages[claude.login.result]
      : undefined;
  return (
    <div className="flex flex-col gap-3">
      {ended && <Banner role="alert" tone={ended.tone} title={ended.title} />}
      <Button
        size="lg"
        block
        icon={<ArrowSquareOutIcon weight="bold" />}
        loading={login.pending || claude.account.status === 'checking'}
        onClick={() => login.run('browser')}
      >
        Claude로 로그인
      </Button>
      <p className="text-center text-caption text-text-muted">
        공식 Claude 로그인 페이지가 브라우저에서 열립니다. {appName}은 로그인 정보를 읽거나 저장하지
        않습니다.
      </p>
    </div>
  );
}
