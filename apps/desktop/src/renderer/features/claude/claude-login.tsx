import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { tr } from '@tethercat/protocol';
import { Banner, Button, Spinner } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { appName } from '../../lib/app-name.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

const endedMessages = {
  cancelled: { tone: 'neutral', title: tr('로그인을 취소했습니다.', 'Sign-in was canceled.') },
  timed_out: {
    tone: 'accent',
    title: tr(
      '시간이 지나 로그인을 멈췄습니다. 다시 시도해 주세요.',
      'Sign-in took too long and was stopped. Please try again.',
    ),
  },
  failed: {
    tone: 'danger',
    title: tr('로그인하지 못했습니다. 다시 시도해 주세요.', 'Couldn’t sign in. Please try again.'),
  },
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
        title={tr('Claude를 실행하지 못했습니다', 'Couldn’t run Claude')}
        action={
          <Button variant="secondary" size="sm" loading={refresh.pending} onClick={refresh.run}>
            {tr('다시 확인', 'Check again')}
          </Button>
        }
      >
        {tr(
          `${words.claudeBlocked} 계속되면 앱을 다시 설치해 주세요.`,
          `${words.claudeBlocked} If this keeps happening, reinstall the app.`,
        )}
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
                ? tr(
                    `${words.loginWindow}에서 로그인해 주세요`,
                    `Sign in using the ${words.loginWindow}`,
                  )
                : tr('브라우저에서 로그인해 주세요', 'Sign in using your browser')}
            </p>
            <p className="text-caption text-text-muted">
              {inConsole
                ? tr(
                    '창에 나온 주소를 브라우저에서 열고, 받은 코드를 그 창에 붙여 넣으세요.',
                    'Open the address shown in the window in your browser, then paste the code you get into that window.',
                  )
                : tr(
                    '로그인을 마치면 이 화면이 저절로 바뀝니다.',
                    'This screen changes by itself once you’ve signed in.',
                  )}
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
            {tr('브라우저 다시 열기', 'Open browser again')}
          </Button>
          {!inConsole && (
            <Button variant="ghost" size="sm" onClick={() => login.run('console')}>
              {tr('안 열려요', 'It doesn’t open')}
            </Button>
          )}
          <Button variant="ghost" size="sm" loading={cancel.pending} onClick={cancel.run}>
            {tr('취소', 'Cancel')}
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
        {tr('Claude로 로그인', 'Sign in with Claude')}
      </Button>
      <p className="text-center text-caption text-text-muted">
        {tr(
          `공식 Claude 로그인 페이지가 브라우저에서 열립니다. ${appName}은 로그인 정보를 읽거나 저장하지 않습니다.`,
          `The official Claude sign-in page opens in your browser. ${appName} doesn’t read or store your sign-in details.`,
        )}
      </p>
    </div>
  );
}
