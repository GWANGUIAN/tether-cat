// 로그인 없이도 SDK → claude.exe → 앱 오류 안내까지의 경로가 이어지는지 확인한다.
import { runClaude } from '../src/agent.js';
import { FakePhone, startCore } from '../test/helpers.js';
const { core, stop } = await startCore(runClaude);
core.on('log', (l) => console.log(l));
const { phone } = await FakePhone.pair(core);
phone.send({ type: 'chat', id: '1', text: '안녕' });
const m = await phone.next((x) => ['task_done', 'task_error'].includes(x.type), 50_000);
console.log(m.type, m.text);
await stop();
process.exit(0);
