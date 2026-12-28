import { afterEach, beforeEach, expect, it } from 'vitest';
import type { CatalogEntry, OAuthSetup } from '../catalog/types.js';
import { FakeService } from '../testing/index.js';
import { checkEntry } from './check-entry.js';

let remote: FakeService;
beforeEach(async () => {
  remote = await FakeService.start({ tools: [], scopes: ['notes'] });
});
afterEach(() => remote.close());

const entryFor = (oauth: OAuthSetup, docs = '/.well-known/oauth-authorization-server') =>
  ({
    id: 'sample',
    name: '샘플',
    category: '메모',
    description: '',
    methods: [{ kind: 'remote-mcp', url: remote.url, oauth }],
    abilities: { read: [], ask: [] },
    tools: {},
    help: [],
    source: { url: `${remote.origin}${docs}`, checkedAt: '2026-12-29' },
  }) satisfies CatalogEntry;

it('로그인하지 않고 문서, 주소, 로그인 정보를 확인한다', async () => {
  const { passed, problems } = await checkEntry(entryFor({ scopes: ['notes'] }));
  expect(problems).toEqual([]);
  expect(passed).toHaveLength(3);
  expect([remote.authorizeRequests, remote.tokenRequests, remote.calls]).toEqual([[], [], []]);
});

it('없어진 문서, 모르는 권한, 바뀐 로그인 서버를 알린다', async () => {
  const { problems } = await checkEntry(
    entryFor({ scopes: ['notes', 'admin'], issuer: 'https://login.example.com' }, '/gone'),
  );
  expect(problems.join('\n')).toMatch(/HTTP 404/);
  expect(problems.join('\n')).toMatch(/admin/);
  expect(problems.join('\n')).toMatch(/로그인 서버가 바뀜/);
});
