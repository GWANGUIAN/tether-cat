import { createId } from '@tethercat/link';
import {
  type ApprovalPreview,
  AppErrorException,
  createAppError,
  type FileChange,
  type Risk,
} from '@tethercat/protocol';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { openRoom, scrollTo } from './chat-screen.js';
import { FakePc } from './fake-pc.js';
import { openApp, openSyncedApp } from './render-app.js';

const button = (name: string | RegExp) => page.getByRole('button', { name });

const file = (path: string, more: Partial<FileChange> = {}): FileChange => ({
  path,
  change: 'modified',
  additions: 1,
  deletions: 1,
  hunks: [
    {
      lines: [
        { kind: 'removed', number: 1, text: '사과' },
        { kind: 'added', number: 1, text: `포도 ${path}` },
      ],
    },
  ],
  canUndo: true,
  ...more,
});

async function openChat(count = 2) {
  const pc = new FakePc();
  const roomId = pc.addRoom({ title: '여행', count });
  const app = await openSyncedApp(pc);
  await openRoom('여행');
  const runId = pc.startRun(roomId);
  const ask = (
    title: string,
    preview: ApprovalPreview,
    {
      risk = 'command',
      ...options
    }: {
      risk?: Risk;
      canAllowEdits?: boolean;
      canAllowSite?: boolean;
      grant?: { label: string };
      canSwitchToAuto?: boolean;
    } = {},
  ) => {
    const requestId = createId();
    pc.add(roomId, {
      type: 'approval.requested',
      runId,
      requestId,
      risk,
      title,
      preview,
      expiresAt: Date.now() + 60_000,
      ...options,
    });
    return requestId;
  };
  const answers = () => pc.requests.filter(({ type }) => type === 'approval.respond');
  return { ...app, roomId, runId, ask, answers };
}

const card = (name: string) => page.getByRole('article', { name });

describe('승인', () => {
  it('명령을 모두 보여 주고, 허용하면 결과가 올 때까지 다시 누를 수 없습니다', async () => {
    const { pc, roomId, runId, ask, answers } = await openChat();
    const command = `echo ${'아주 긴 명령 '.repeat(60)}끝`;
    const requestId = ask('이 명령을 실행할까요?', {
      facts: [{ label: '위치', value: 'C:\\문서' }],
      body: command,
    });
    await expect.element(page.getByText(command)).toBeVisible();
    await button('실행하기').click();
    await expect.element(page.getByText('답을 전하고 있어요')).toBeVisible();
    await button('실행하기').click({ force: true });
    expect(answers()).toMatchObject([{ requestId, decision: 'allow' }]);
    pc.add(roomId, { type: 'request.resolved', runId, requestId, outcome: 'allowed' });
    await expect.element(page.getByText('허용했어요')).toBeVisible();
    await expect.element(button('실행하기')).not.toBeInTheDocument();
  });

  it('여러 요청은 온 차례대로 답합니다', async () => {
    const { pc, roomId, runId, ask, answers } = await openChat();
    const first = ask('첫 번째 명령', { facts: [], body: 'echo 1' });
    const second = ask('두 번째 명령', { facts: [], body: 'echo 2' });
    const allow = (name: string) => card(name).getByRole('button', { name: '실행하기' });
    await expect.element(card('두 번째 명령').getByText(/앞의 요청에 먼저/)).toBeVisible();
    await expect.element(allow('두 번째 명령')).toBeDisabled();
    await allow('첫 번째 명령').click();
    pc.add(roomId, { type: 'request.resolved', runId, requestId: first, outcome: 'allowed' });
    await allow('두 번째 명령').click();
    expect(answers()).toMatchObject([{ requestId: first }, { requestId: second }]);
  });

  it('편집은 바뀌는 곳을 보여 주고, 이번 작업의 편집을 한 번에 허용할 수 있습니다', async () => {
    const { ask, answers } = await openChat();
    const { canUndo: _, ...diff } = file('메모/a.txt');
    ask('이 파일을 고칠까요?', { facts: [], diff }, { risk: 'edit', canAllowEdits: true });
    await expect.element(page.getByText('포도 메모/a.txt')).toBeVisible();
    await button('이번 작업 동안 이 폴더의 편집 허용').click();
    expect(answers()).toMatchObject([{ decision: 'allow', allowEdits: true }]);
  });

  it('같은 사이트의 보내기를 이번 작업 동안 묻지 않게 할 수 있습니다', async () => {
    const { pc, roomId, runId, ask, answers } = await openChat();
    const requestId = ask(
      '“보내기” 버튼을 누를까요?',
      { facts: [] },
      { risk: 'send', grant: { label: 'mail.example.com' } },
    );
    await button('이번 작업 동안 mail.example.com에서 보내기는 묻지 않기').click();
    expect(answers()).toMatchObject([{ requestId, decision: 'allow', allowSimilar: true }]);
    const outcome = { outcome: 'allowed', allowedSimilar: true } as const;
    pc.add(roomId, { type: 'request.resolved', runId, requestId, ...outcome });
    await expect.element(page.getByText(/이번 작업 동안 같은 일은 묻지 않아요/)).toBeVisible();
  });

  it('카드에서 이 채팅을 알아서 진행하게 바꿀 수 있고, 바꾸지 못하면 허용하지 않습니다', async () => {
    const { pc, roomId, ask, answers } = await openChat();
    const requestId = ask(
      '이 명령을 실행할까요?',
      { facts: [], body: 'pnpm test' },
      { canSwitchToAuto: true },
    );
    const allowAndSwitch = button('허용하고 이 채팅은 알아서 진행하기');
    pc.failNext = new AppErrorException(createAppError('INTERNAL', '바꾸지 못했습니다.'));
    await allowAndSwitch.click();
    await expect.element(page.getByText('바꾸지 못했습니다.')).toBeVisible();
    await expect.element(allowAndSwitch).toBeEnabled();
    expect(answers()).toEqual([]);
    await allowAndSwitch.click();
    await expect.poll(answers).toMatchObject([{ requestId, decision: 'allow' }]);
    expect(pc.rooms.get(roomId)?.permissionMode).toBe('auto');
  });

  it('내 정보를 처음 넣는 사이트는 다음부터 묻지 않게 할 수 있습니다', async () => {
    const { pc, roomId, runId, ask, answers } = await openChat();
    const preview = {
      facts: [
        { label: '사이트', value: 'booking.example.com', emphasis: true },
        { label: '입력할 항목', value: '이름, 전화번호' },
      ],
    };
    const title = '이 사이트에 내 정보를 입력할까요?';
    const requestId = ask(title, preview, { risk: 'personal', canAllowSite: true });
    await expect.element(page.getByText('booking.example.com')).toBeVisible();
    await expect.element(button('허용하기')).toBeEnabled();
    await button('허용하고 다음부터 이 사이트에는 묻지 않기').click();
    expect(answers()).toMatchObject([{ requestId, decision: 'allow', allowSite: true }]);
    const outcome = { outcome: 'allowed', allowedSite: true } as const;
    pc.add(roomId, { type: 'request.resolved', runId, requestId, ...outcome });
    await expect.element(page.getByText(/다음부터 이 사이트에는 묻지 않아요/)).toBeVisible();
  });

  it('거절하면서 대신 할 일을 적어 보냅니다', async () => {
    const { pc, roomId, runId, ask, answers } = await openChat();
    const requestId = ask('이 명령을 실행할까요?', { facts: [], body: 'del a.txt' });
    // 한 번에 허용할 수 없는 요청에는 그 버튼이 없습니다.
    await expect.element(button(/편집 허용/)).not.toBeInTheDocument();
    await button('거절하고 지시하기').click();
    await expect.element(button('거절하고 보내기')).toBeDisabled();
    await userEvent.fill(page.getByRole('textbox', { name: '대신 할 일' }), ' 지우지 마 ');
    await button('거절하고 보내기').click();
    await expect.poll(answers).toMatchObject([{ decision: 'deny', note: '지우지 마' }]);
    const outcome = { outcome: 'denied', note: '지우지 마' } as const;
    pc.add(roomId, { type: 'request.resolved', runId, requestId, ...outcome });
    await expect.element(page.getByText('거절하고 지시했어요: 지우지 마')).toBeVisible();
  });

  it('저장된 지난 요청은 PC와 확인하기 전에 답할 수 없습니다', async () => {
    const { pc, client, store, roomId, runId, ask, answers } = await openChat();
    const requestId = ask('이 명령을 실행할까요?', { facts: [], body: 'echo 1' });
    await expect.element(button('실행하기')).toBeEnabled();
    await client.stop();
    await openApp({ pc, store });
    await openRoom('여행');
    await expect.element(page.getByText('PC와 연결되면 답할 수 있어요')).toBeVisible();
    for (const name of ['실행하기', '거절', '거절하고 지시하기']) {
      await expect.element(page.getByRole('button', { name, exact: true })).toBeDisabled();
    }
    // 폰이 꺼진 동안 PC에서 끝난 요청입니다.
    pc.add(roomId, { type: 'request.resolved', runId, requestId, outcome: 'expired' });
    pc.connect();
    await expect.element(page.getByText('답할 시간이 지나 실행하지 않았어요')).toBeVisible();
    await expect.element(button('실행하기')).not.toBeInTheDocument();
    expect(answers()).toEqual([]);
  });

  it('전하지 못하면 알리고 다시 답할 수 있습니다', async () => {
    const { pc, ask } = await openChat();
    ask('이 명령을 실행할까요?', { facts: [], body: 'echo 1' });
    pc.failNext = new AppErrorException(createAppError('REQUEST_EXPIRED', '이미 끝난 요청입니다.'));
    await button('실행하기').click();
    await expect.element(page.getByText('이미 끝난 요청입니다.')).toBeVisible();
    await expect.element(button('실행하기')).toBeEnabled();
  });

  it('위를 읽는 중에 요청이 오면 바로 갈 수 있는 버튼을 보여 줍니다', async () => {
    const { ask } = await openChat(40);
    await scrollTo(1500);
    ask('이 명령을 실행할까요?', { facts: [], body: 'echo 1' });
    await button('답을 기다리는 요청 보기').click();
    await expect.element(button('실행하기')).toBeInViewport();
    await expect.element(button('답을 기다리는 요청 보기')).not.toBeInTheDocument();
  });
});

async function openChanges(files: FileChange[]) {
  const chat = await openChat();
  const { pc, roomId, runId } = chat;
  const step = { runId, stepId: 'c' };
  pc.add(roomId, { type: 'step.started', ...step, kind: 'command', label: '명령 실행' });
  pc.add(roomId, { type: 'step.finished', ...step, status: 'done' });
  pc.add(roomId, { type: 'files.changed', runId, files });
  pc.finishRun(roomId, runId);
  await page.getByRole('list', { name: '바뀐 파일' }).getByRole('button').first().click();
  const undos = () => pc.requests.filter(({ type }) => type === 'files.undo');
  return { ...chat, undos, sheet: page.getByRole('dialog', { name: '작업 상세' }) };
}

const confirm = (name: string) => page.getByRole('alertdialog').getByRole('button', { name });

describe('바뀐 파일', () => {
  it('비교하고 되돌리며, 되돌릴 수 없는 것을 알립니다', async () => {
    const env = file('.env', { hunks: [], omitted: 'secret', canUndo: false });
    const { sheet, undos, runId } = await openChanges([file('a.txt'), file('b.txt'), env]);
    await expect.element(sheet.getByText('포도 a.txt')).toBeVisible();
    await expect.element(sheet.getByText(/명령이 바꾼 파일은/)).toBeVisible();
    await expect.element(sheet.getByText(/비밀 값이 있을 수 있는/)).toBeInTheDocument();
    await expect.element(sheet.getByText(/보관하지 않아 되돌릴 수 없어요/)).toBeInTheDocument();
    await sheet.getByRole('button', { name: 'a.txt 되돌리기' }).click();
    expect(undos()).toEqual([]);
    await confirm('되돌리기').click();
    await expect.element(sheet.getByText('이 파일은 되돌렸어요.')).toBeVisible();
    expect(undos()).toMatchObject([{ runId, paths: ['a.txt'], overwrite: false }]);
  });

  it('작업 뒤에 바뀐 파일은 덮어쓰기 전에 다시 확인합니다', async () => {
    const { pc, sheet, undos } = await openChanges([file('a.txt'), file('b.txt')]);
    pc.undoResults.push({ status: 'conflict', paths: ['b.txt'] });
    await sheet.getByRole('button', { name: '모두 되돌리기' }).click();
    await confirm('되돌리기').click();
    await expect.element(page.getByText(/b\.txt 파일은 작업 뒤에 또 바뀌었어요/)).toBeVisible();
    expect(undos()).toHaveLength(1);
    await confirm('그래도 되돌리기').click();
    await expect.poll(undos).toMatchObject([
      { paths: ['a.txt', 'b.txt'], overwrite: false },
      { paths: ['a.txt', 'b.txt'], overwrite: true },
    ]);
  });

  it('작업 중이거나 끊긴 동안에는 되돌릴 수 없습니다', async () => {
    const { pc, roomId, sheet } = await openChanges([file('a.txt')]);
    const undo = sheet.getByRole('button', { name: 'a.txt 되돌리기' });
    await expect.element(undo).toBeEnabled();
    pc.disconnect();
    await expect.element(undo).toBeDisabled();
    pc.connect();
    await expect.element(undo).toBeEnabled();
    pc.startRun(roomId);
    await expect.element(undo).toBeDisabled();
  });
});

it('방 설정에서 권한을 바꿉니다', async () => {
  const { pc, roomId } = await openChat();
  await button('더 보기').click();
  await button('권한').click();
  await expect.element(page.getByRole('radio', { name: '확인 후 실행' })).toBeChecked();
  await page.getByRole('radio', { name: '읽기 전용' }).click();
  await expect.poll(() => pc.rooms.get(roomId)?.permissionMode).toBe('read_only');
});

it('새 채팅은 알아서 진행으로 시작하고, 이 권한을 모르는 PC에는 보여 주지 않습니다', async () => {
  const pc = new FakePc();
  const app = await openSyncedApp(pc);
  await button('새 채팅').click();
  await button('권한: 알아서 진행').click();
  await expect.element(page.getByRole('radio', { name: '알아서 진행' })).toBeChecked();
  await app.client.stop();

  const old = new FakePc();
  old.autoMode = false;
  await openSyncedApp(old);
  await button('새 채팅').click();
  await button('권한: 확인 후 실행').click();
  await expect.element(page.getByRole('radio', { name: '편집 자동 허용' })).toBeVisible();
  await expect.element(page.getByRole('radio', { name: '알아서 진행' })).not.toBeInTheDocument();
});
