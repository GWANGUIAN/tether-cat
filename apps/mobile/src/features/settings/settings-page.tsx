import {
  ClockIcon,
  IdentificationCardIcon,
  NotePencilIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import { UsageLimits } from '@tethercat/chat';
import { currentLanguage, languageNames, languageSchema } from '@tethercat/i18n';
import {
  Button,
  DeviceTile,
  IconButton,
  List,
  ListItem,
  Switch,
  RadioGroup,
  type TileStatus,
  useToast,
} from '@tethercat/ui';
import { type ReactNode, useState } from 'react';
import { changeLanguage } from '../../lib/language.js';
import { usePlatform } from '../../lib/platform-context.js';
import { useSecretInput } from '../../lib/secret-input.js';
import { useTheme } from '../../lib/theme.js';
import { type AppLock, LockSettings } from '../app-lock/index.js';
import type { ConnectionSummary } from '../connection/index.js';
import { MyInfoSheet } from '../my-info/index.js';
import { NotificationSettings } from '../notifications/index.js';
import { AddPcItem, ManagePcsItem, type Pc, usePcName, usePcs } from '../pcs/index.js';
import { UpdateSettings } from '../updates/index.js';
import { t } from '../../messages/index.js';

const themes = [
  { value: 'system', label: t('settings.follow-phone-settings') },
  { value: 'light', label: t('settings.light') },
  { value: 'dark', label: t('settings.dark') },
] as const;

const languages = languageSchema.options.map((value) => ({ value, label: languageNames[value] }));

const tileStatus: Record<ConnectionSummary['status'], TileStatus> = {
  online: 'connected',
  connecting: 'disconnected',
  offline: 'disconnected',
  failed: 'attention',
};

export interface SettingsPageProps {
  pc: Pc;
  lock: AppLock;
  connection: ConnectionSummary;
  onOpenSchedules: () => void;
  onOpenTemplates: () => void;
}

export function SettingsPage({
  pc,
  lock,
  connection,
  onOpenSchedules,
  onOpenTemplates,
}: SettingsPageProps) {
  const [theme, setTheme] = useTheme();
  const secretInput = useSecretInput();
  const { onShare, dictation } = usePlatform();
  const { client } = pc;
  const { pcs, openPanel } = usePcs();
  const pcName = usePcName(pc);
  const [isMyInfoOpen, setIsMyInfoOpen] = useState(false);
  const toast = useToast();
  const openMyInfo = async () => {
    if (await lock.confirm()) setIsMyInfoOpen(true);
    else
      toast({
        title: t('settings.couldnt-verify'),
        tone: 'danger',
      });
  };
  return (
    <div className="flex flex-col gap-10">
      <SettingsSection title={pcName}>
        <List variant="card" aria-label={t('settings.connected-pc')}>
          <DeviceTile
            kind="pc"
            name={pcName}
            status={tileStatus[connection.status]}
            statusLabel={connection.text}
            action={
              <IconButton
                label={t('settings.rename-pc-name', { pcName })}
                icon={<PencilSimpleIcon weight="bold" />}
                onClick={() => openPanel({ name: 'rename', pc })}
              />
            }
          />
        </List>
        <List variant="card" aria-label={t('settings.settings-for-this-pc')}>
          <ListItem
            title={t('settings.schedules')}
            description={t('settings.your-pc-starts-by-itself')}
            leading={<ClockIcon aria-hidden className="size-6" />}
            chevron
            onSelect={onOpenSchedules}
          />
          <ListItem
            title={t('settings.saved-requests')}
            description={t('settings.pick-them-from-message-box')}
            leading={<NotePencilIcon aria-hidden className="size-6" />}
            chevron
            onSelect={onOpenTemplates}
          />
          <ListItem
            title={t('settings.my-info')}
            description={t('settings.name-phone-number-date')}
            leading={<IdentificationCardIcon aria-hidden className="size-6" />}
            chevron
            onSelect={() => void openMyInfo()}
          />
        </List>
        <MyInfoSheet client={client} isOpen={isMyInfoOpen} onClose={() => setIsMyInfoOpen(false)} />
        <UsageLimits client={client} />
        {pcs.length === 1 && (
          <Button variant="secondary" onClick={() => openPanel({ name: 'remove', pc })}>
            {t('settings.remove-from-this-phone')}
          </Button>
        )}
      </SettingsSection>
      <SettingsSection title={t('settings.this-phone')}>
        <List variant="card" aria-label={t('settings.pc-connection')}>
          <AddPcItem />
          <ManagePcsItem />
        </List>
        <div className="mt-3 flex flex-col gap-8">
          <NotificationSettings />
          <LockSettings lock={lock} />
          <RadioGroup
            label={t('settings.theme')}
            options={themes}
            value={theme}
            onValueChange={(value) => {
              const selected = themes.find((option) => option.value === value);
              if (selected) setTheme(selected.value);
            }}
          />
          <RadioGroup
            // 다른 언어로 잘못 바꿔도 찾을 수 있게 두 언어로 적습니다.
            label={t('settings.language')}
            options={languages}
            value={currentLanguage()}
            onValueChange={(value) => changeLanguage(languageSchema.parse(value))}
          />
          <p className="-mt-6 text-caption text-text-muted">
            {t('settings.progress-steps-and-claudes-replies')}
          </p>
          {secretInput.change && (
            <Switch
              label={t('settings.enter-sign-in-details')}
              description={t('settings.on-i-phone-apps-screens')}
              checked={secretInput.enabled}
              onCheckedChange={secretInput.change}
            />
          )}
          <UpdateSettings />
          {!dictation && (
            <section className="flex flex-col gap-1">
              <h2 className="text-label font-bold text-text-muted">
                {t('settings.typing-with-your-voice')}
              </h2>
              <p className="text-label text-text-muted">{t('settings.tap-message-box-in-chat')}</p>
            </section>
          )}
          {!onShare && (
            <section className="flex flex-col gap-1">
              <h2 className="text-label font-bold text-text-muted">
                {t('settings.sending-text-and-files')}
              </h2>
              <p className="text-label text-text-muted">{t('settings.this-app-doesnt-appear')}</p>
            </section>
          )}
        </div>
      </SettingsSection>
    </div>
  );
}

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-title font-bold wrap-anywhere">{title}</h2>
      {children}
    </section>
  );
}
