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

type Settings = AppState['settings'];
type Changes = Partial<Pick<Settings, 'theme' | 'closeAction'>> & {
  launchAtLogin?: boolean;
  keepAwakeForSchedules?: boolean;
  notifications?: boolean;
};

const themeOptions = (systemTheme: string) =>
  [
    { value: 'system', label: systemTheme },
    { value: 'light', label: '밝게' },
    { value: 'dark', label: '어둡게' },
  ] satisfies { value: Settings['theme']; label: string }[];

const closeOptions = [
  { value: 'ask', label: '물어보기' },
  { value: 'tray', label: '트레이에서 계속 실행' },
  { value: 'quit', label: '완전히 종료' },
] satisfies { value: Settings['closeAction']; label: string }[];

export function SettingsPage({ state }: { state: AppState }) {
  const { theme, closeAction, launchAtLogin, keepAwakeForSchedules, notifications } =
    state.settings;
  const words = platformWords[state.app.platform];
  const themes = themeOptions(words.systemTheme);
  const update = useAction((changes: Changes) => unwrap(desktop.updateSettings(changes)));
  return (
    <>
      <Section title="일반">
        <Select
          label="화면 테마"
          options={themes}
          value={theme}
          onValueChange={(value) => {
            const selected = themes.find((option) => option.value === value);
            if (selected) update.run({ theme: selected.value });
          }}
        />
        {words.closeHint === undefined ? (
          <Select
            label="창을 닫을 때"
            hint="완전히 종료하면 다시 켤 때까지 폰에서 이 PC를 쓸 수 없습니다."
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
              ? '설치한 앱에서만 켤 수 있습니다.'
              : `창을 띄우지 않고 ${words.background}에서 시작합니다.`
          }
          checked={launchAtLogin === true}
          disabled={launchAtLogin === null}
          onCheckedChange={(checked) => update.run({ launchAtLogin: checked })}
        />
        <Switch
          label="이 PC에 알림 보내기"
          description="창을 보고 있지 않을 때 확인할 일과 끝난 작업을 알립니다. 대화 내용은 넣지 않습니다. 폰의 알림은 폰에서 정합니다."
          checked={notifications}
          onCheckedChange={(checked) => update.run({ notifications: checked })}
        />
        <Switch
          label="예약을 위해 절전하지 않기"
          description={`켜 둔 예약이 있으면 PC가 저절로 절전하지 않아 전기를 더 씁니다. 꺼 두면 절전 중에 지난 예약은 PC를 켰을 때 알려 드립니다. 작업하는 동안에는 이 설정과 상관없이 절전하지 않습니다.${words.keepAwakeNote ? ` ${words.keepAwakeNote}` : ''}`}
          checked={keepAwakeForSchedules}
          onCheckedChange={(checked) => update.run({ keepAwakeForSchedules: checked })}
        />
      </Section>
      <Section title="중계 서버">
        <List variant="card">
          <ListItem
            title={state.relay.url === null ? '등록하지 않음' : new URL(state.relay.url).host}
            description="폰과 이 PC를 이어 주는 서버"
            trailing={<RegisterDialog url={state.relay.url} />}
          />
        </List>
      </Section>
      <Section title="브라우저">
        <BlockedSites sites={state.settings.blockedSites} />
      </Section>
      <Section title="백업">
        <BackupRows />
      </Section>
      <Section title="업데이트">
        <List variant="card">
          <UpdateRow app={state.app} update={state.update} />
        </List>
      </Section>
      <Section title="진단">
        <List variant="card">
          <ListItem
            title="진단 로그"
            description="문제가 생겼을 때 원인을 찾는 기록입니다. 대화 내용과 로그인 정보는 없습니다."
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
          다시 등록
        </Button>
      </DialogTrigger>
      <DialogContent
        title="중계 서버에 등록"
        description="서버 주소가 바뀌었을 때만 다시 등록하면 됩니다."
        closeLabel="닫기"
      >
        <RelayForm url={url} submitLabel="등록" onRegistered={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
