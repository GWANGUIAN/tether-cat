// 연동 목록의 모든 주소와 로그인 정보를 점검합니다. 로그인하지 않으며, 문제가 있으면 종료 코드가 1입니다.
// 사용법: pnpm smoke:connectors [연동 이름...]
import { catalog } from '../catalog/index.js';
import { checkEntry } from './check-entry.js';

const wanted = process.argv.slice(2);
const entries = catalog.filter(({ id }) => wanted.length === 0 || wanted.includes(id));
const results = await Promise.all(entries.map(checkEntry));
for (const { id, passed, problems } of results) {
  const verifiedAt = entries.find((entry) => entry.id === id)?.verifiedAt;
  const state = verifiedAt === undefined ? '확인 전' : `확인함 ${verifiedAt}`;
  console.log(`${problems.length === 0 ? '통과' : '실패'}  ${id} (${state})`);
  if (wanted.length > 0) for (const name of passed) console.log(`      ${name}`);
  for (const problem of problems) console.log(`      ${problem}`);
}
const failed = results.filter(({ problems }) => problems.length > 0).length;
console.log(`\n연동 ${results.length}개 중 ${results.length - failed}개 통과`);
if (failed > 0 || results.length === 0) process.exitCode = 1;
