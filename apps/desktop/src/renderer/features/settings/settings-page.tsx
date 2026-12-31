import { tr } from '@tethercat/protocol';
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

type Settings = AppState['settings'];
type Changes = Partial<Pick<Settings, 'theme' | 'closeAction'>> & {
  launchAtLogin?: boolean;
  keepAwakeForSchedules?: boolean;
  notifications?: boolean;
};

const themeOptions = (systemTheme: string) =>
  [
    { value: 'system', label: systemTheme },
    { value: 'light', label: tr('밝게', 'Light') },
    { value: 'dark', label: tr('어둡게', 'Dark') },
  ] satisfies { value: Settings['theme']; label: string }[];

const closeOptions = [
  { value: 'ask', label: tr('물어보기', 'Ask') },
  { value: 'tray', label: tr('트레이에서 계속 실행', 'Keep running in the tray') },
  { value: 'quit', label: tr('완전히 종료', 'Quit') },
] satisfies { value: Settings['closeAction']; label: string }[];

export function SettingsPage({ state }: { state: AppState }) {
  const { theme, closeAction, launchAtLogin, keepAwakeForSchedules, notifications } =
    state.settings;
  const words = platformWords[state.app.platform];
  const themes = themeOptions(words.systemTheme);
  const update = useAction((changes: Changes) => unwrap(desktop.updateSettings(changes)));
  return (
    <>
      <Section title={tr('일반', 'General')}>
        <LanguageSelect />
        <Select
          label={tr('화면 테마', 'Theme')}
          options={themes}
          value={theme}
          onValueChange={(value) => {
            const selected = themes.find((option) => option.value === value);
            if (selected) update.run({ theme: selected.value });
          }}
        />
        {words.closeHint === undefined ? (
          <Select
            label={tr('창을 닫을 때', 'When closing the window')}
            hint={tr(
              '완전히 종료하면 다시 켤 때까지 폰에서 이 PC를 쓸 수 없습니다.',
              'If you quit, your phone can’t use this PC until you open the app again.',
            )}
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
              ? tr('설치한 앱에서만 켤 수 있습니다.', 'Only available in the installed app.')
              : tr(
                  `창을 띄우지 않고 ${words.background}에서 시작합니다.`,
                  `Starts in the ${words.background} without opening a window.`,
                )
          }
          checked={launchAtLogin === true}
          disabled={launchAtLogin === null}
          onCheckedChange={(checked) => update.run({ launchAtLogin: checked })}
        />
        <Switch
          label={tr('이 PC에 알림 보내기', 'Show notifications on this PC')}
          description={tr(
            '창을 보고 있지 않을 때 확인할 일과 끝난 작업을 알립니다. 대화 내용은 넣지 않습니다. 폰의 알림은 폰에서 정합니다.',
            'Tells you about approvals and finished tasks when you’re not looking at the window. Chat content isn’t included. Phone notifications are set on the phone.',
          )}
          checked={notifications}
          onCheckedChange={(checked) => update.run({ notifications: checked })}
        />
        <Switch
          label={tr('예약을 위해 절전하지 않기', 'Stay awake for schedules')}
          description={tr(
            `켜 둔 예약이 있으면 PC가 저절로 절전하지 않아 전기를 더 씁니다. 꺼 두면 절전 중에 지난 예약은 PC를 켰을 때 알려 드립니다. 작업하는 동안에는 이 설정과 상관없이 절전하지 않습니다.${words.keepAwakeNote ? ` ${words.keepAwakeNote}` : ''}`,
            `When a schedule is on, your PC won’t go to sleep by itself, which uses more power. When this is off, you’re told about schedules missed during sleep once the PC wakes up. The PC never sleeps during a task, whatever this is set to.${words.keepAwakeNote ? ` ${words.keepAwakeNote}` : ''}`,
          )}
          checked={keepAwakeForSchedules}
          onCheckedChange={(checked) => update.run({ keepAwakeForSchedules: checked })}
        />
      </Section>
      <Section title={tr('중계 서버', 'Relay server')}>
        <List variant="card">
          <ListItem
            title={
              state.relay.url === null
                ? tr('등록하지 않음', 'Not registered')
                : new URL(state.relay.url).host
            }
            description={tr(
              '폰과 이 PC를 이어 주는 서버',
              'The server that links your phone and this PC',
            )}
            trailing={<RegisterDialog url={state.relay.url} />}
          />
        </List>
      </Section>
      <Section title={tr('브라우저', 'Browser')}>
        <BlockedSites sites={state.settings.blockedSites} />
      </Section>
      <Section title={tr('백업', 'Backup')}>
        <BackupRows />
      </Section>
      <Section title={tr('업데이트', 'Updates')}>
        <List variant="card">
          <UpdateRow app={state.app} update={state.update} />
        </List>
      </Section>
      <Section title={tr('진단', 'Diagnostics')}>
        <List variant="card">
          <ListItem
            title={tr('진단 로그', 'Diagnostic log')}
            description={tr(
              '문제가 생겼을 때 원인을 찾는 기록입니다. 대화 내용과 로그인 정보는 없습니다.',
              'Records that help find the cause of a problem. They don’t include chats or sign-in details.',
            )}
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
          {tr('다시 등록', 'Register again')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={tr('중계 서버에 등록', 'Register with the relay server')}
        description={tr(
          '서버 주소가 바뀌었을 때만 다시 등록하면 됩니다.',
          'You only need to register again if the server address changed.',
        )}
        closeLabel={tr('닫기', 'Close')}
      >
        <RelayForm
          url={url}
          submitLabel={tr('등록', 'Register')}
          onRegistered={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
