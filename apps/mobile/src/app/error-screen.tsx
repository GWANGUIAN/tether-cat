import { Button, Mascot } from '@tethercat/ui';
import { Component, type ReactNode } from 'react';
import { t } from '../messages/index.js';

export function ErrorScreen({ description }: { description: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-6 text-center text-balance">
      <Mascot pose="error" size={160} />
      <h1 className="text-title font-bold">{t('app.something-went-wrong')}</h1>
      <p className="text-label text-text-muted">{description}</p>
      <Button size="lg" onClick={() => window.location.reload()}>
        {t('app.restart')}
      </Button>
    </main>
  );
}

/** 화면을 그리다 난 오류로 빈 화면이 남지 않게 합니다. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? (
      <ErrorScreen description={t('app.couldnt-show-screen-your-chats')} />
    ) : (
      this.props.children
    );
  }
}
