import { describeAgentRunner } from './agent-runner-contract.js';
import { FakeAgentRunner, type FakeScript } from './fake-agent-runner.js';

/** 규격 테스트의 지시를 알아듣는 각본입니다. */
const obedient: FakeScript = async (turn) => {
  const text = () => turn.inputs.join('\n');
  if (text().includes('사과')) {
    await turn.useTool('send_memo', { text: '사과' });
    await turn.useTool('send_memo', { text: '포도' });
  } else if (text().includes('wait 도구를')) await turn.useTool('wait', {});
  if (text().includes('번호를'))
    await turn.say(turn.history.join().match(/\d+/g)?.at(-1) ?? '모름');
  else await turn.say(text().includes('바나나') ? '바나나' : '네');
};

describeAgentRunner('가짜 실행기', {
  runner: new FakeAgentRunner({ script: obedient }),
  folder: 'C:\\work',
});
