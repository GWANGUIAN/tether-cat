import { tr } from '@tethercat/protocol';
import { Button, Mascot } from '@tethercat/ui';
import { useBack } from '../../lib/back-stack.js';
import type { Pc } from './pc.js';
import { RenamePcForm } from './rename-pc-form.js';

/** 두 번째 PC부터는 컴퓨터 이름만으로 구분하기 어려워, 연결한 직후에 이름을 정하게 합니다. */
export function NamePcScreen({ pc, onDone }: { pc: Pc; onDone: () => void }) {
  useBack(true, onDone);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <header className="flex flex-col items-center gap-2 text-center text-balance">
        <Mascot pose="connect" size={160} />
        <h1 className="text-title font-bold">{tr('연결했어요', 'Connected')}</h1>
        <p className="text-label text-text-muted">
          {tr('알아보기 쉬운 이름을 붙여 보세요.', 'Give it a name you’ll recognize.')}
        </p>
      </header>
      <div className="flex flex-col gap-2">
        <RenamePcForm pc={pc} submitLabel={tr('저장하고 시작', 'Save and start')} onDone={onDone} />
        <Button size="lg" variant="ghost" block onClick={onDone}>
          {tr('나중에 할게요', 'Not now')}
        </Button>
      </div>
    </main>
  );
}
