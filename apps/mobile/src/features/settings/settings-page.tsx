import {
  ClockIcon,
  IdentificationCardIcon,
  NotePencilIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import { UsageLimits } from '@tethercat/chat';
import { currentLanguage, languageNames, languageSchema, tr } from '@tethercat/protocol';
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

const themes = [
  { value: 'system', label: tr('폰 설정 따르기', 'Follow phone settings') },
  { value: 'light', label: tr('밝게', 'Light') },
  { value: 'dark', label: tr('어둡게', 'Dark') },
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
        title: tr(
          '본인인지 확인하지 못해 열지 않았습니다.',
          'Couldn’t verify it’s you, so it wasn’t opened.',
        ),
        tone: 'danger',
      });
  };
  return (
    <div className="flex flex-col gap-10">
      <SettingsSection title={pcName}>
        <List variant="card" aria-label={tr('연결한 PC', 'Connected PC')}>
          <DeviceTile
            kind="pc"
            name={pcName}
            status={tileStatus[connection.status]}
            statusLabel={connection.text}
            action={
              <IconButton
                label={tr(`${pcName} 이름 바꾸기`, `Rename ${pcName}`)}
                icon={<PencilSimpleIcon weight="bold" />}
                onClick={() => openPanel({ name: 'rename', pc })}
              />
            }
          />
        </List>
        <List variant="card" aria-label={tr('이 PC의 설정', 'Settings for this PC')}>
          <ListItem
            title={tr('예약', 'Schedules')}
            description={tr(
              '정한 시각에 PC가 혼자 시작해요',
              'Your PC starts by itself at the time you set',
            )}
            leading={<ClockIcon aria-hidden className="size-6" />}
            chevron
            onSelect={onOpenSchedules}
          />
          <ListItem
            title={tr('자주 쓰는 지시', 'Saved requests')}
            description={tr('입력창에서 골라 써요', 'Pick them from the message box')}
            leading={<NotePencilIcon aria-hidden className="size-6" />}
            chevron
            onSelect={onOpenTemplates}
          />
          <ListItem
            title={tr('내 정보', 'My info')}
            description={tr('이름, 전화번호, 생년월일', 'Name, phone number, date of birth')}
            leading={<IdentificationCardIcon aria-hidden className="size-6" />}
            chevron
            onSelect={() => void openMyInfo()}
          />
        </List>
        <MyInfoSheet client={client} isOpen={isMyInfoOpen} onClose={() => setIsMyInfoOpen(false)} />
        <UsageLimits client={client} />
        {pcs.length === 1 && (
          <Button variant="secondary" onClick={() => openPanel({ name: 'remove', pc })}>
            {tr('이 폰에서 연결 지우기', 'Remove from this phone')}
          </Button>
        )}
      </SettingsSection>
      <SettingsSection title={tr('이 폰', 'This phone')}>
        <List variant="card" aria-label={tr('PC 연결', 'PC connection')}>
          <AddPcItem />
          <ManagePcsItem />
        </List>
        <div className="mt-3 flex flex-col gap-8">
          <NotificationSettings />
          <LockSettings lock={lock} />
          <RadioGroup
            label={tr('화면 테마', 'Theme')}
            options={themes}
            value={theme}
            onValueChange={(value) => {
              const selected = themes.find((option) => option.value === value);
              if (selected) setTheme(selected.value);
            }}
          />
          <RadioGroup
            // 다른 언어로 잘못 바꿔도 찾을 수 있게 두 언어로 적습니다.
            label={tr('언어 (Language)', 'Language (언어)')}
            options={languages}
            value={currentLanguage()}
            onValueChange={(value) => changeLanguage(languageSchema.parse(value))}
          />
          <p className="-mt-6 text-caption text-text-muted">
            {tr(
              '진행 단계와 Claude의 답변은 PC 앱에서 고른 언어로 나옵니다.',
              'Progress steps and Claude’s replies use the language chosen in the PC app.',
            )}
          </p>
          {secretInput.change && (
            <Switch
              label={tr('이 폰에서 로그인 값 입력', 'Enter sign-in details on this phone')}
              description={tr(
                '아이폰은 앱의 화면을 인터넷에서 받아 옵니다. 그 서버가 해킹되면 여기에 입력한 비밀번호가 새어 나갈 수 있습니다. 꺼 두면 PC에서 직접 입력합니다.',
                'On iPhone, the app’s screens are loaded from the internet. If that server is hacked, passwords you enter here could leak. When this is off, you enter them on your PC.',
              )}
              checked={secretInput.enabled}
              onCheckedChange={secretInput.change}
            />
          )}
          <UpdateSettings />
          {!dictation && (
            <section className="flex flex-col gap-1">
              <h2 className="text-label font-bold text-text-muted">
                {tr('음성으로 입력하기', 'Typing with your voice')}
              </h2>
              <p className="text-label text-text-muted">
                {tr(
                  '채팅의 입력창을 누른 뒤 키보드의 마이크를 눌러 말해 주세요. 마이크가 없으면 아이폰의 설정에서 일반 > 키보드 > 받아쓰기 활성화를 켜 주세요.',
                  'Tap the message box in a chat, then tap the microphone on the keyboard and speak. If there’s no microphone, turn on Settings > General > Keyboard > Enable Dictation on your iPhone.',
                )}
              </p>
            </section>
          )}
          {!onShare && (
            <section className="flex flex-col gap-1">
              <h2 className="text-label font-bold text-text-muted">
                {tr('다른 앱의 글과 파일 보내기', 'Sending text and files from other apps')}
              </h2>
              <p className="text-label text-text-muted">
                {tr(
                  '이 앱은 아이폰의 공유 목록에 나타나지 않습니다. 글이나 링크는 복사한 뒤 채팅의 입력창을 길게 눌러 붙여 넣고, 사진과 파일은 입력창의 클립 버튼으로 골라 주세요.',
                  'This app doesn’t appear in the iPhone share menu. Copy text or links, then touch and hold the message box in a chat to paste. Add photos and files with the paperclip button.',
                )}
              </p>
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
