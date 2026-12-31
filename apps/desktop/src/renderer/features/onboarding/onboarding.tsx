import { tr } from '@tethercat/protocol';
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

type Step = Exclude<AppState['onboarding'], 'done'>;

const steps: readonly Step[] = ['relay', 'claude', 'workspace', 'phone'];

const intro: Record<Step, { pose: MascotPose; title: string; description: string }> = {
  relay: {
    pose: 'hello',
    title: tr('안녕하세요, 이 PC를 등록할게요', 'Hi! Let’s register this PC'),
    description: tr(
      '밖에서도 폰으로 이 PC를 찾을 수 있게 내 중계 서버에 등록합니다.',
      'Registering it with your relay server lets your phone find this PC from anywhere.',
    ),
  },
  claude: {
    pose: 'thinking',
    title: tr('Claude에 로그인해 주세요', 'Sign in to Claude'),
    description: tr(
      '시킨 일은 이 PC에서 내 Claude 계정으로 처리합니다.',
      'Your tasks are done on this PC with your Claude account.',
    ),
  },
  workspace: {
    pose: 'folder',
    title: tr('작업할 폴더를 골라 주세요', 'Choose folders to work in'),
    description: tr(
      `${appName}은 추가한 폴더에서만 파일을 읽고 고칩니다. 나중에 추가해도 됩니다.`,
      `${appName} only reads and edits files in the folders you add. You can add them later too.`,
    ),
  },
  phone: {
    pose: 'connect',
    title: tr('폰을 연결해 주세요', 'Connect your phone'),
    description: tr(
      `폰에 ${appName} 앱을 설치한 뒤 연결합니다. 나중에 폰 메뉴에서 해도 됩니다.`,
      `Install the ${appName} app on your phone and connect it. You can also do this later from the Phones menu.`,
    ),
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
            {tr(`${steps.length}단계 중 ${number}단계`, `Step ${number} of ${steps.length}`)}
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
        <RelayForm
          url={state.relay.url}
          submitLabel={tr('등록하고 계속', 'Register and continue')}
        />
      );
    case 'claude':
      return <ClaudeLogin claude={state.claude} app={state.app} />;
    case 'workspace':
      return (
        <div className="flex flex-col gap-4">
          {state.workspaces.length > 0 && <WorkspaceList workspaces={state.workspaces} />}
          <AddWorkspaceButton app={state.app} />
          <FinishStepButton step="workspace">
            {state.workspaces.length > 0 ? tr('계속', 'Continue') : tr('나중에 추가', 'Add later')}
          </FinishStepButton>
        </div>
      );
    case 'phone':
      return (
        <div className="flex flex-col gap-6">
          <PhoneSetup pairing={state.pairing} />
          <FinishStepButton step="phone">
            {state.devices.length > 0
              ? tr('시작하기', 'Get started')
              : tr('나중에 연결', 'Connect later')}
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
