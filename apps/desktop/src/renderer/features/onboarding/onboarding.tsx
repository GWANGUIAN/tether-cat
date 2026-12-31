import { Button, Mascot, type MascotPose } from '@tethercat/ui';
import type { ReactNode } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { appName } from '../../lib/app-name.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { ClaudeLogin } from '../claude/index.js';
import { PhoneSetup } from '../devices/index.js';
import { RelayForm } from '../relay/index.js';
import { LanguageSelect } from '../settings/index.js';
import { AddWorkspaceButton, WorkspaceList } from '../workspaces/index.js';
import { t } from '../../../messages/index.js';

type Step = Exclude<AppState['onboarding'], 'done'>;

const steps: readonly Step[] = ['relay', 'claude', 'workspace', 'phone'];

const intro: Record<Step, { pose: MascotPose; title: string; description: string }> = {
  relay: {
    pose: 'hello',
    title: t('onboarding.hi-lets-register-this-pc'),
    description: t('onboarding.registering-it-with-your-relay'),
  },
  claude: {
    pose: 'thinking',
    title: t('onboarding.sign-in-to-claude'),
    description: t('onboarding.your-tasks-are-done'),
  },
  workspace: {
    pose: 'folder',
    title: t('onboarding.choose-folders-to-work-in'),
    description: t('onboarding.app-name-only-reads', { appName }),
  },
  phone: {
    pose: 'connect',
    title: t('onboarding.connect-your-phone'),
    description: t('onboarding.install-app-name-app', { appName }),
  },
};

/** 어느 단계인지는 main이 저장된 상태로 정하므로, 중간에 꺼도 이어서 할 수 있습니다. */
export function Onboarding({ state, step }: { state: AppState; step: Step }) {
  const { pose, title, description } = intro[step];
  const number = steps.indexOf(step) + 1;
  return (
    <main className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-7 px-6 py-10">
        <header className="flex flex-col items-center gap-2 text-center text-balance">
          <Mascot pose={pose} size={132} />
          <p className="text-caption font-semibold text-text-muted tabular-nums">
            {t('onboarding.step-number-of-count', { number, count: steps.length })}
          </p>
          <h1 className="text-title font-bold">{title}</h1>
          <p className="text-label text-text-muted">{description}</p>
        </header>
        <StepBody state={state} step={step} />
        {step === 'relay' && <LanguageSelect />}
      </div>
    </main>
  );
}

function StepBody({ state, step }: { state: AppState; step: Step }): ReactNode {
  switch (step) {
    case 'relay':
      return (
        <RelayForm url={state.relay.url} submitLabel={t('onboarding.register-and-continue')} />
      );
    case 'claude':
      return <ClaudeLogin claude={state.claude} app={state.app} />;
    case 'workspace':
      return (
        <div className="flex flex-col gap-4">
          {state.workspaces.length > 0 && <WorkspaceList workspaces={state.workspaces} />}
          <AddWorkspaceButton app={state.app} />
          <FinishStepButton step="workspace">
            {state.workspaces.length > 0 ? t('onboarding.continue') : t('onboarding.add-later')}
          </FinishStepButton>
        </div>
      );
    case 'phone':
      return (
        <div className="flex flex-col gap-6">
          <PhoneSetup pairing={state.pairing} />
          <FinishStepButton step="phone">
            {state.devices.length > 0 ? t('onboarding.get-started') : t('onboarding.connect-later')}
          </FinishStepButton>
        </div>
      );
  }
}

function FinishStepButton({ step, children }: { step: 'workspace' | 'phone'; children: string }) {
  const finish = useAction(() => unwrap(desktop.finishOnboardingStep({ step })));
  return (
    <Button size="lg" block loading={finish.pending} onClick={finish.run}>
      {children}
    </Button>
  );
}
