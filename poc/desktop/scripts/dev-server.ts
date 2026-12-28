// 안드로이드 앱 개발·통합 테스트용 서버. Claude 대신 입력을 한 번 요청하고 끝낸다. 루프백에서만 연다.
import { startCore } from '../test/helpers.js';
const { core, stop } = await startCore(async (prompt, d) => {
  d.progress('폰에서 입력을 기다리는 중');
  const v = await d.askUser('localhost', '테스트 로그인', [
    { ref: 'e1', label: '이메일', kind: 'email' },
    { ref: 'e2', label: '비밀번호', kind: 'password' },
  ]);
  return { text: `${prompt} 완료 (값 ${v.length}개)`, turns: 1, durationMs: 0 };
}, { port: Number(process.env.PORT ?? 0) });
console.log(core.createLink().link);
process.stdin.on('data', (b) => {
  const cmd = b.toString().trim();
  if (cmd === 'drop') (core as any).server.client?.terminate();
  if (cmd === 'unpair') core.unpair();
  if (cmd === 'link') console.log(core.createLink().link);
});
process.stdin.on('end', () => void stop().then(() => process.exit(0)));
