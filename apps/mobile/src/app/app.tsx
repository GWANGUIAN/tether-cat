import { plural, tr } from '@tethercat/protocol';
import { useToast } from '@tethercat/ui';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { LockCover, LockScreen } from '../features/app-lock/index.js';
import { PhoneLoginsContext } from '../features/connectors/index.js';
import { NotificationsContext } from '../features/notifications/index.js';
import { PairingScreen } from '../features/pairing/index.js';
import {
  NamePcScreen,
  type Pc,
  type PcPanel,
  PcPanels,
  PcsContext,
  type PcsContextValue,
} from '../features/pcs/index.js';
import { ShareSheet } from '../features/share/index.js';
import { UpdateContext, usePhoneUpdate } from '../features/updates/index.js';
import { goBack } from '../lib/back-stack.js';
import { usePlatform } from '../lib/platform-context.js';
import { Home, type OpenedRoom, type TabId } from './home.js';
import type { Session, SessionState } from './session.js';

export function App({ session }: { session: Session }) {
  const platform = usePlatform();
  const state = useSyncExternalStore(session.state.subscribe, session.state.get);
  useEffect(() => platform.onBack(goBack), [platform]);

  if (state.status === 'unpaired') {
    const pair = async (record: Parameters<Session['add']>[0]) => {
      await session.add(record);
    };
    return <PairingScreen notice={state.notice} onPaired={pair} />;
  }
  return (
    <NotificationsContext value={session.notifications}>
      <PhoneLoginsContext value={session.logins}>
        <Paired session={session} {...state} />
      </PhoneLoginsContext>
    </NotificationsContext>
  );
}

interface PairedProps extends Omit<Extract<SessionState, { status: 'paired' }>, 'status'> {
  session: Session;
}

/** PC를 바꿔도 이어지는 것을 둡니다. 탭, PC의 목록, 공유받은 것, 앱의 업데이트입니다. */
function Paired({ session, pcs, current }: PairedProps) {
  const { isLocked, isCovered } = useSyncExternalStore(
    session.lock.state.subscribe,
    session.lock.state.get,
  );
  const update = usePhoneUpdate(() => session.updates);
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('rooms');
  const [panel, setPanel] = useState<PcPanel>();
  /** 다른 PC를 연결하는 중이면 `pairing`이고, 연결한 뒤 이름을 정하는 동안에는 그 PC입니다. */
  const [adding, setAdding] = useState<'pairing' | Pc>();
  /** 잠긴 동안에는 대화를 그리지 않으므로, 풀었을 때 다시 열 방을 기억합니다. */
  const openedRoom = useRef<OpenedRoom>(undefined);
  const rememberRoom = useCallback((room: OpenedRoom | undefined) => {
    openedRoom.current = room;
  }, []);
  const switcher = useRef<HTMLButtonElement>(null);
  /** 앱을 열 때는 그대로 보이고, PC를 바꿨을 때만 새 내용이 부드럽게 나타납니다. */
  const [shown, setShown] = useState({ pc: current, isSwitched: false });
  if (shown.pc !== current) setShown({ pc: current, isSwitched: true });

  const warn = useCallback((title: string) => toast({ title, tone: 'danger' }), [toast]);
  const revokedName = useSyncExternalStore(session.revokedName.subscribe, session.revokedName.get);
  useEffect(() => {
    if (revokedName === undefined || session.revokedName.get() === undefined) return;
    session.revokedName.set(undefined);
    toast({
      title: tr(
        `‘${revokedName}’에서 이 폰의 연결을 해제해 저장된 대화를 지웠습니다.`,
        `This phone was disconnected from “${revokedName}”, so its saved chats were deleted.`,
      ),
    });
  }, [revokedName, session, toast]);

  const { problem } = session.logins;
  const loginProblem = useSyncExternalStore(problem.subscribe, problem.get);
  useEffect(() => {
    if (loginProblem === undefined || problem.get() === undefined) return;
    problem.set(undefined);
    warn(loginProblem);
  }, [loginProblem, problem, warn]);

  const arrival = useSyncExternalStore(session.arrival.subscribe, session.arrival.get);
  const shared = arrival?.kind === 'share' && !arrival.target ? arrival.shared : undefined;
  useEffect(() => {
    if (!shared || isLocked) return;
    if (shared.failed > 0)
      warn(
        tr(
          `파일 ${shared.failed}개를 읽지 못했습니다.`,
          `Couldn’t read ${plural(shared.failed, 'file')}.`,
        ),
      );
    if (shared.text === '' && shared.files.length === 0) session.finishArrival();
  }, [shared, isLocked, warn, session]);

  const context = useMemo(
    (): PcsContextValue => ({
      pcs,
      current,
      select: ({ id }) => session.select(id),
      add: () => {
        setPanel(undefined);
        setAdding('pairing');
      },
      remove: ({ id }) => session.remove(id),
      openPanel: setPanel,
    }),
    [session, pcs, current],
  );

  if (isLocked) {
    const removeAll = () =>
      void session
        .removeAll()
        .catch(() => warn(tr('연결을 지우지 못했습니다.', 'Couldn’t remove the connection.')));
    return <LockScreen lock={session.lock} onUnpair={removeAll} />;
  }
  // 이름을 정하거나 설정을 보는 동안 그 PC의 연결이 지워질 수 있습니다.
  const added = typeof adding === 'object' && pcs.includes(adding) ? adding : undefined;
  const openedPanel = panel && 'pc' in panel && !pcs.includes(panel.pc) ? undefined : panel;
  const stopAdding = () => setAdding(undefined);
  const screen =
    adding === 'pairing' ? (
      <PairingScreen
        onPaired={async (record) => setAdding(await session.add(record))}
        onCancel={stopAdding}
      />
    ) : added ? (
      <NamePcScreen pc={added} onDone={stopAdding} />
    ) : (
      <>
        <Home
          key={current.id}
          pc={current}
          session={session}
          arrival={arrival}
          tab={tab}
          onTabChange={setTab}
          openedRoom={openedRoom}
          onRoomChange={rememberRoom}
          switcher={switcher}
          isSwitched={shown.isSwitched}
        />
        <PcPanels panel={openedPanel} switcher={switcher} />
        <ShareSheet
          shared={shared}
          onSelect={(pc, roomId) =>
            session.putShared({ pcId: pc.id, ...(roomId !== undefined && { roomId }) })
          }
          onClose={session.finishArrival}
        />
      </>
    );
  return (
    <PcsContext value={context}>
      <UpdateContext value={update}>
        {screen}
        {isCovered && <LockCover />}
      </UpdateContext>
    </PcsContext>
  );
}
