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
import { MAX_PC_NAME_LENGTH } from '@tethercat/protocol';
import { type ReactNode, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { ClaudeLogin, claudeSummary } from '../claude/index.js';
import { RelayForm, relaySummary } from '../relay/index.js';
import { UpdateBanner } from '../updates/index.js';
import { t } from '../../../messages/index.js';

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
            {isReady ? t('status.ready-to-go') : t('status.something-needs-your-attention')}
          </p>
          <PcName app={state.app} />
        </div>
      </section>
      <List variant="card" aria-label={t('status.connection-status')}>
        <StatusRow
          icon={<CloudIcon weight="fill" />}
          title={t('status.relay-server')}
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
          title={t('status.browser')}
          summary={
            state.browser.installed
              ? {
                  status: 'connected',
                  label: t('status.available'),
                  detail: t('status.tasks-open-their-own-chrome'),
                }
              : {
                  status: 'attention',
                  label: t('status.chrome-not-found'),
                  detail: t('status.install-chrome-to-let'),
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
            label={t('status.rename-pc')}
            icon={<PencilSimpleIcon weight="bold" />}
          />
        </DialogTrigger>
        <DialogContent title={t('status.rename-pc')} closeLabel={t('status.close')}>
          <PcNameForm
            name={app.pcName}
            label={t('status.pc-name')}
            hint={t('status.all-connected-phones-show')}
            placeholder={app.computerName}
            submitLabel={t('status.save')}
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
      title={t('status.backup-restored')}
      dismiss={{ label: t('status.close-notice'), onDismiss: dismiss.run }}
    >
      <ul className="flex list-disc flex-col gap-1 pl-4">
        <li>{t('status.reconnect-your-phones-from-phones')}</li>
        <li>{t('status.my-info-isnt-part')}</li>
        <li>{t('status.only-connectors-already-connected')}</li>
        <li>{t('status.all-schedules-are-turned-off')}</li>
        <li>{t('status.claude-doesnt-remember-earlier-parts')}</li>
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
        {relay.status === 'disconnected' ? t('status.reconnect-now') : t('status.try-again')}
      </Button>
    );
  }
  if (relay.status === 'connected' || relay.status === 'connecting') return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          {t('status.register')}
        </Button>
      </DialogTrigger>
      <DialogContent title={t('status.register-with-relay-server')} closeLabel={t('status.close')}>
        <RelayForm
          url={relay.url}
          submitLabel={t('status.register')}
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
          {t('status.sign-out')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        title={t('status.sign-out-of-claude')}
        description={t('status.you-cant-give-it-tasks')}
        cancelLabel={t('status.cancel')}
        actionLabel={t('status.sign-out')}
        onAction={logout.run}
      />
    </AlertDialog>
  );
}
