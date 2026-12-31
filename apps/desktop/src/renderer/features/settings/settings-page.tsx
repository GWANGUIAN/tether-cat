import {
  Button,
  Dialog,
  DialogContent,
  DialogTrigger,
  List,
  ListItem,
  Select,
  Switch,
} from '@tethercat/ui';
import { type ReactNode, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import { platformWords } from '../../../shared/platform-words.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { RelayForm } from '../relay/index.js';
import { UpdateRow } from '../updates/index.js';
import { BackupRows } from './backup-rows.js';
import { BlockedSites } from './blocked-sites.js';
import { DiagnosticLogDialog } from './diagnostic-log-dialog.js';
import { LanguageSelect } from './language-select.js';
import { t } from '../../../messages/index.js';

type Settings = AppState['settings'];
type Changes = Partial<Pick<Settings, 'theme' | 'closeAction'>> & {
  launchAtLogin?: boolean;
  keepAwakeForSchedules?: boolean;
  notifications?: boolean;
};

const themeOptions = (systemTheme: string) =>
  [
    { value: 'system', label: systemTheme },
    { value: 'light', label: t('settings.light') },
    { value: 'dark', label: t('settings.dark') },
  ] satisfies { value: Settings['theme']; label: string }[];

const closeOptions = [
  { value: 'ask', label: t('settings.ask') },
  { value: 'tray', label: t('settings.keep-running-in-tray') },
  { value: 'quit', label: t('settings.quit') },
] satisfies { value: Settings['closeAction']; label: string }[];

export function SettingsPage({ state }: { state: AppState }) {
  const { theme, closeAction, launchAtLogin, keepAwakeForSchedules, notifications } =
    state.settings;
  const words = platformWords[state.app.platform];
  const themes = themeOptions(words.systemTheme);
  const update = useAction((changes: Changes) => unwrap(desktop.updateSettings(changes)));
  return (
    <>
      <Section title={t('settings.general')}>
        <LanguageSelect />
        <Select
          label={t('settings.theme')}
          options={themes}
          value={theme}
          onValueChange={(value) => {
            const selected = themes.find((option) => option.value === value);
            if (selected) update.run({ theme: selected.value });
          }}
        />
        {words.closeHint === undefined ? (
          <Select
            label={t('settings.when-closing-window')}
            hint={t('settings.if-you-quit-your-phone')}
            options={closeOptions}
            value={closeAction}
            onValueChange={(value) => {
              const selected = closeOptions.find((option) => option.value === value);
              if (selected) update.run({ closeAction: selected.value });
            }}
          />
        ) : (
          <p className="text-caption text-text-muted">{words.closeHint}</p>
        )}
        <Switch
          label={words.launchAtLoginSetting}
          description={
            launchAtLogin === null
              ? t('settings.only-available-in-installed-app')
              : t('settings.starts-in-background-without-opening', { background: words.background })
          }
          checked={launchAtLogin === true}
          disabled={launchAtLogin === null}
          onCheckedChange={(checked) => update.run({ launchAtLogin: checked })}
        />
        <Switch
          label={t('settings.show-notifications-on-this-pc')}
          description={t('settings.tells-you-about-approvals')}
          checked={notifications}
          onCheckedChange={(checked) => update.run({ notifications: checked })}
        />
        <Switch
          label={t('settings.stay-awake-for-schedules')}
          description={`${t('settings.when-schedule')}${words.keepAwakeNote ? ` ${words.keepAwakeNote}` : ''}`}
          checked={keepAwakeForSchedules}
          onCheckedChange={(checked) => update.run({ keepAwakeForSchedules: checked })}
        />
      </Section>
      <Section title={t('settings.relay-server')}>
        <List variant="card">
          <ListItem
            title={
              state.relay.url === null
                ? t('settings.not-registered')
                : new URL(state.relay.url).host
            }
            description={t('settings.server-that-links-your-phone')}
            trailing={<RegisterDialog url={state.relay.url} />}
          />
        </List>
      </Section>
      <Section title={t('settings.browser')}>
        <BlockedSites sites={state.settings.blockedSites} />
      </Section>
      <Section title={t('settings.backup')}>
        <BackupRows />
      </Section>
      <Section title={t('settings.updates')}>
        <List variant="card">
          <UpdateRow app={state.app} update={state.update} />
        </List>
      </Section>
      <Section title={t('settings.diagnostics')}>
        <List variant="card">
          <ListItem
            title={t('settings.diagnostic-log')}
            description={t('settings.records-that-help-find-cause')}
            trailing={<DiagnosticLogDialog />}
          />
        </List>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-label font-semibold text-text-muted">{title}</h2>
      {children}
    </section>
  );
}

function RegisterDialog({ url }: { url: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          {t('settings.register-again')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={t('settings.register-with-relay-server')}
        description={t('settings.you-only-need-to-register')}
        closeLabel={t('settings.close')}
      >
        <RelayForm
          url={url}
          submitLabel={t('settings.register')}
          onRegistered={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
