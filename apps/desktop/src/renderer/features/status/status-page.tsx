import { BrowserIcon, CloudIcon, PencilSimpleIcon } from '@phosphor-icons/react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
  Avatar,
  Badge,
  Banner,
  Button,
  ClaudeIcon,
  Dialog,
  DialogContent,
  DialogTrigger,
  IconButton,
  List,
  ListItem,
  Mascot,
  PcNameForm,
  type TileStatus,
  type Tone,
} from '@tethercat/ui';
import { tr } from '@tethercat/i18n';
import { MAX_PC_NAME_LENGTH } from '@tethercat/protocol';
import { type ReactNode, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { ClaudeLogin, claudeSummary } from '../claude/index.js';
import { RelayForm, relaySummary } from '../relay/index.js';
import { UpdateBanner } from '../updates/index.js';

const toneByStatus: Record<TileStatus, Tone> = {
  connected: 'success',
  disconnected: 'neutral',
  attention: 'accent',
};

export function StatusPage({ state }: { state: AppState }) {
  const relay = relaySummary(state);
  const claude = claudeSummary(state.claude);
  const isReady = relay.status === 'connected' && claude.status === 'connected';
  const needsLogin = state.claude.account.status !== 'signed_in';

  return (
    <>
      {state.restoreNotice && <RestoreNotice />}
      <UpdateBanner update={state.update} />
      <section className="squircle flex items-center gap-5 rounded-card bg-surface px-6 py-5">
        <Mascot pose={isReady ? 'hello' : 'waiting'} size={96} />
        <div className="min-w-0">
          <p className="text-title font-bold">
            {isReady
              ? tr('준비됐어요', 'Ready to go')
              : tr('확인할 것이 있어요', 'Something needs your attention')}
          </p>
          <PcName app={state.app} />
        </div>
      </section>
      <List variant="card" aria-label={tr('연결 상태', 'Connection status')}>
        <StatusRow
          icon={<CloudIcon weight="fill" />}
          title={tr('중계 서버', 'Relay server')}
          summary={relay}
          action={<RelayAction relay={state.relay} />}
        />
        <StatusRow
          icon={<ClaudeIcon />}
          tone="neutral"
          title="Claude"
          summary={claude}
          action={state.claude.account.status === 'signed_in' && <LogoutButton />}
        />
        <StatusRow
          icon={<BrowserIcon weight="fill" />}
          title={tr('브라우저', 'Browser')}
          summary={
            state.browser.installed
              ? {
                  status: 'connected',
                  label: tr('사용 가능', 'Available'),
                  detail: tr(
                    '작업할 때 평소 쓰는 창과 별도로 전용 Chrome을 엽니다.',
                    'Tasks open their own Chrome, separate from the windows you normally use.',
                  ),
                }
              : {
                  status: 'attention',
                  label: tr('Chrome 없음', 'Chrome not found'),
                  detail: tr(
                    'Chrome을 설치하면 웹사이트 작업도 할 수 있습니다.',
                    'Install Chrome to let it work on websites too.',
                  ),
                }
          }
          action={null}
        />
      </List>
      {needsLogin && <ClaudeLogin claude={state.claude} app={state.app} />}
    </>
  );
}

function PcName({ app }: { app: AppState['app'] }) {
  const [open, setOpen] = useState(false);
  const rename = useAction(async (name: string) => {
    await unwrap(desktop.renamePc({ name }));
    setOpen(false);
  });
  return (
    <div className="flex items-center gap-1">
      <p className="min-w-0 text-label wrap-anywhere text-text-muted">{app.pcName}</p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <IconButton
            size="sm"
            label={tr('PC 이름 바꾸기', 'Rename PC')}
            icon={<PencilSimpleIcon weight="bold" />}
          />
        </DialogTrigger>
        <DialogContent title={tr('PC 이름 바꾸기', 'Rename PC')} closeLabel={tr('닫기', 'Close')}>
          <PcNameForm
            name={app.pcName}
            label={tr('PC 이름', 'PC name')}
            hint={tr(
              '연결된 모든 폰에 이 이름으로 보여요. 비우면 컴퓨터 이름으로 돌아가요.',
              'All connected phones show this name. Leave it blank to use the computer’s name.',
            )}
            placeholder={app.computerName}
            submitLabel={tr('저장', 'Save')}
            maxLength={MAX_PC_NAME_LENGTH}
            pending={rename.pending}
            onSubmit={rename.run}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** 백업에 없어 저절로 돌아오지 않는 것을 알려 줍니다. */
function RestoreNotice() {
  const dismiss = useAction(() => unwrap(desktop.dismissRestoreNotice()));
  return (
    <Banner
      tone="accent"
      title={tr('백업으로 되돌렸습니다', 'Backup restored')}
      dismiss={{ label: tr('안내 닫기', 'Close notice'), onDismiss: dismiss.run }}
    >
      <ul className="flex list-disc flex-col gap-1 pl-4">
        <li>
          {tr(
            '폰 메뉴에서 폰을 다시 연결해 주세요.',
            'Reconnect your phones from the Phones menu.',
          )}
        </li>
        <li>
          {tr(
            '내 정보는 백업에 없습니다. 내 정보 메뉴에서 다시 등록해 주세요.',
            'My info isn’t part of the backup. Add it again in the My info menu.',
          )}
        </li>
        <li>
          {tr(
            '연동은 이 PC에 연결해 둔 것만 쓸 수 있습니다.',
            'Only connectors already connected on this PC are available.',
          )}
        </li>
        <li>
          {tr(
            '예약은 모두 꺼 두었습니다. 예약 메뉴에서 확인하고 켜 주세요.',
            'All schedules are turned off. Check them in the Schedules menu and turn them on.',
          )}
        </li>
        <li>
          {tr(
            'Claude는 되돌린 대화의 앞 내용을 기억하지 못합니다.',
            'Claude doesn’t remember the earlier parts of restored chats.',
          )}
        </li>
      </ul>
    </Banner>
  );
}

function StatusRow({
  icon,
  tone = 'primary',
  title,
  summary,
  action,
}: {
  icon: ReactNode;
  tone?: Tone;
  title: string;
  summary: { status: TileStatus; label: string; detail: string };
  action: ReactNode;
}) {
  return (
    <ListItem
      title={title}
      leading={<Avatar alt="" tone={tone} fallback={icon} />}
      description={
        <span className="flex flex-col items-start gap-1">
          <span>{summary.detail}</span>
          <Badge aria-live="polite" tone={toneByStatus[summary.status]} dot>
            {summary.label}
          </Badge>
        </span>
      }
      trailing={action}
    />
  );
}

function RelayAction({ relay }: { relay: AppState['relay'] }) {
  const [open, setOpen] = useState(false);
  const reconnect = useAction(() => unwrap(desktop.reconnectRelay()));
  if (relay.status === 'disconnected' || relay.status === 'secrets_unavailable') {
    return (
      <Button variant="secondary" size="sm" loading={reconnect.pending} onClick={reconnect.run}>
        {relay.status === 'disconnected'
          ? tr('지금 다시 연결', 'Reconnect now')
          : tr('다시 시도', 'Try again')}
      </Button>
    );
  }
  if (relay.status === 'connected' || relay.status === 'connecting') return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          {tr('등록', 'Register')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={tr('중계 서버에 등록', 'Register with the relay server')}
        closeLabel={tr('닫기', 'Close')}
      >
        <RelayForm
          url={relay.url}
          submitLabel={tr('등록', 'Register')}
          onRegistered={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function LogoutButton() {
  const logout = useAction(() => unwrap(desktop.logoutClaude()));
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="secondary" size="sm" loading={logout.pending}>
          {tr('로그아웃', 'Sign out')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        title={tr('Claude에서 로그아웃할까요?', 'Sign out of Claude?')}
        description={tr(
          '다시 로그인할 때까지 작업을 시킬 수 없습니다. 이 PC의 다른 Claude 앱에는 영향이 없습니다.',
          'You can’t give it tasks until you sign in again. Other Claude apps on this PC aren’t affected.',
        )}
        cancelLabel={tr('취소', 'Cancel')}
        actionLabel={tr('로그아웃', 'Sign out')}
        onAction={logout.run}
      />
    </AlertDialog>
  );
}
