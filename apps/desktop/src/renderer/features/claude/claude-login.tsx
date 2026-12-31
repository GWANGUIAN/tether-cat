import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { Banner, Button, Spinner } from '@tethercat/ui';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { appName } from '../../lib/app-name.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

const endedMessages = {
  cancelled: { tone: 'neutral', title: t('claude.sign-in-was-canceled') },
  timed_out: {
    tone: 'accent',
    title: t('claude.sign-in-took-too-long'),
  },
  failed: {
    tone: 'danger',
    title: t('claude.couldnt-sign-in-please-try'),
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
        title={t('claude.couldnt-run-claude')}
        action={
          <Button variant="secondary" size="sm" loading={refresh.pending} onClick={refresh.run}>
            {t('claude.check-again')}
          </Button>
        }
      >
        {t('claude.claude-blocked-if-this-keeps', { claudeBlocked: words.claudeBlocked })}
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
                ? t('claude.sign-in-using-login-window', { loginWindow: words.loginWindow })
                : t('claude.sign-in-using-your-browser')}
            </p>
            <p className="text-caption text-text-muted">
              {inConsole
                ? t('claude.open-address-shown-in-window')
                : t('claude.this-screen-changes-by-itself')}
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
            {t('claude.open-browser-again')}
          </Button>
          {!inConsole && (
            <Button variant="ghost" size="sm" onClick={() => login.run('console')}>
              {t('claude.it-doesnt-open')}
            </Button>
          )}
          <Button variant="ghost" size="sm" loading={cancel.pending} onClick={cancel.run}>
            {t('claude.cancel')}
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
        {t('claude.sign-in-with-claude')}
      </Button>
      <p className="text-center text-caption text-text-muted">
        {t('claude.official-claude-sign-in-page', { appName })}
      </p>
    </div>
  );
}
