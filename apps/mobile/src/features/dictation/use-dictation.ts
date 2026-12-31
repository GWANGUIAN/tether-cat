import { useEffect, useRef, useState } from 'react';
import { usePlatform } from '../../lib/platform-context.js';
import type { DictationEnd, DictationSession } from '../../platform/index.js';
import { t } from '../../messages/index.js';

const NOTICED_KEY = 'dictation-noticed';

const problems: Partial<Record<DictationEnd, string>> = {
  no_speech: t('dictation.couldnt-understand-that-tap-microphone'),
  denied: t('dictation.microphone-isnt-available-allow-microphone'),
  offline: t('dictation.couldnt-reach-speech-recognition-server'),
  failed: t('dictation.couldnt-turn-your-voice-into'),
};

export interface DictationOptions {
  /** 들은 글 전체입니다. 말하는 동안 여러 번 바뀝니다. */
  onText: (text: string) => void;
  onProblem: (message: string) => void;
}

/** 말을 글로 바꿔 입력창에 넣습니다. 보내지는 않습니다. */
export function useDictation({ onText, onProblem }: DictationOptions) {
  const { dictation } = usePlatform();
  const [isAvailable, setIsAvailable] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'noticing' | 'listening'>('idle');
  const session = useRef<DictationSession>(undefined);

  useEffect(() => {
    let isCurrent = true;
    dictation?.isAvailable().then(
      (value) => isCurrent && setIsAvailable(value),
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [dictation]);
  useEffect(
    () => () => {
      session.current?.cancel();
      session.current = undefined;
    },
    [],
  );

  const listen = () => {
    if (!dictation) return;
    setPhase('listening');
    const started = dictation.listen(onText);
    session.current = started;
    void started.ended.then((end) => {
      if (session.current !== started) return;
      session.current = undefined;
      setPhase('idle');
      const problem = problems[end];
      if (problem !== undefined) onProblem(problem);
    });
  };

  return {
    /** 음성 인식 앱이 없으면 버튼도 보이지 않습니다. */
    isAvailable,
    isListening: phase === 'listening',
    toggle: () => {
      if (phase === 'listening') session.current?.stop();
      else if (localStorage.getItem(NOTICED_KEY) === null) setPhase('noticing');
      else listen();
    },
    /** 직접 고치기 시작하면 늦게 온 결과가 덮어쓰지 않게 그만 듣습니다. */
    cancel: () => {
      if (!session.current) return;
      session.current.cancel();
      session.current = undefined;
      setPhase('idle');
    },
    notice: {
      open: phase === 'noticing',
      onAccept: () => {
        localStorage.setItem(NOTICED_KEY, '1');
        listen();
      },
      onCancel: () => setPhase((current) => (current === 'noticing' ? 'idle' : current)),
    },
  };
}
