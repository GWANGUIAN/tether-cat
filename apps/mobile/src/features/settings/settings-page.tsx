import { ClockIcon, IdentificationCardIcon, NotePencilIcon } from '@phosphor-icons/react';
import type { SyncClient } from '@tethercat/client';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
  Button,
  DeviceTile,
  List,
  ListItem,
  Switch,
  RadioGroup,
  type TileStatus,
  useToast,
} from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { usePlatform } from '../../lib/platform-context.js';
import { useSecretInput } from '../../lib/secret-input.js';
import { useTheme } from '../../lib/theme.js';
import { type AppLock, LockSettings } from '../app-lock/index.js';
import type { ConnectionSummary } from '../connection/index.js';
import { MyInfoSheet } from '../my-info/index.js';
import { NotificationSettings } from '../notifications/index.js';
import { UpdateSettings } from '../updates/index.js';
import { UsageLimits } from '../usage/index.js';

const themes = [
  { value: 'system', label: '폰 설정 따르기' },
  { value: 'light', label: '밝게' },
  { value: 'dark', label: '어둡게' },
] as const;

const tileStatus: Record<ConnectionSummary['status'], TileStatus> = {
  online: 'connected',
  connecting: 'disconnected',
  offline: 'disconnected',
  failed: 'attention',
};

export interface SettingsPageProps {
  client: SyncClient;
  pcName: string;
  lock: AppLock;
  connection: ConnectionSummary;
  onOpenSchedules: () => void;
  onOpenTemplates: () => void;
  onUnpair: () => void;
}

export function SettingsPage({
  client,
  pcName,
  lock,
  connection,
  onOpenSchedules,
  onOpenTemplates,
  onUnpair,
}: SettingsPageProps) {
  const [theme, setTheme] = useTheme();
  const secretInput = useSecretInput();
  const { onShare, dictation } = usePlatform();
  const [isAsking, setIsAsking] = useState(false);
  const [isMyInfoOpen, setIsMyInfoOpen] = useState(false);
  const toast = useToast();
  useBack(isAsking, () => setIsAsking(false));
  const openMyInfo = async () => {
    if (await lock.confirm()) setIsMyInfoOpen(true);
    else toast({ title: '본인인지 확인하지 못해 열지 않았습니다.', tone: 'danger' });
  };
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <List variant="card" aria-label="연결한 PC">
          <DeviceTile
            kind="pc"
            name={pcName}
            status={tileStatus[connection.status]}
            statusLabel={connection.text}
          />
        </List>
        <AlertDialog open={isAsking} onOpenChange={setIsAsking}>
          <AlertDialogTrigger asChild>
            <Button variant="secondary">이 폰에서 연결 지우기</Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            title="연결을 지울까요?"
            description={`이 폰에 저장된 대화와 아직 보내지 못한 메시지가 지워집니다. ‘${pcName}’의 대화는 그대로 남지만, 다시 연결할 때까지 이 폰에서 보거나 승인할 수 없습니다. 폰은 PC 한 대와만 연결되므로, 다른 PC와 연결하면 그 PC의 대화만 보입니다.`}
            cancelLabel="취소"
            actionLabel="지우기"
            tone="danger"
            onAction={onUnpair}
          />
        </AlertDialog>
      </section>
      <List variant="card" aria-label="자동화">
        <ListItem
          title="예약"
          description="정한 시각에 PC가 혼자 시작해요"
          leading={<ClockIcon aria-hidden className="size-6" />}
          chevron
          onSelect={onOpenSchedules}
        />
        <ListItem
          title="자주 쓰는 지시"
          description="입력창에서 골라 써요"
          leading={<NotePencilIcon aria-hidden className="size-6" />}
          chevron
          onSelect={onOpenTemplates}
        />
      </List>
      <NotificationSettings />
      <LockSettings lock={lock} />
      <List variant="card" aria-label="개인 정보">
        <ListItem
          title="내 정보"
          description="이름, 전화번호, 생년월일"
          leading={<IdentificationCardIcon aria-hidden className="size-6" />}
          chevron
          onSelect={() => void openMyInfo()}
        />
      </List>
      <MyInfoSheet client={client} isOpen={isMyInfoOpen} onClose={() => setIsMyInfoOpen(false)} />
      <RadioGroup
        label="화면 테마"
        options={themes}
        value={theme}
        onValueChange={(value) => {
          const selected = themes.find((option) => option.value === value);
          if (selected) setTheme(selected.value);
        }}
      />
      {secretInput.change && (
        <Switch
          label="이 폰에서 로그인 값 입력"
          description="아이폰은 앱의 화면을 인터넷에서 받아 옵니다. 그 서버가 해킹되면 여기에 입력한 비밀번호가 새어 나갈 수 있습니다. 꺼 두면 PC에서 직접 입력합니다."
          checked={secretInput.enabled}
          onCheckedChange={secretInput.change}
        />
      )}
      <UsageLimits client={client} />
      <UpdateSettings />
      {!dictation && (
        <section className="flex flex-col gap-1">
          <h2 className="text-label font-bold text-text-muted">음성으로 입력하기</h2>
          <p className="text-label text-text-muted">
            채팅의 입력창을 누른 뒤 키보드의 마이크를 눌러 말해 주세요. 마이크가 없으면 아이폰의
            설정에서 일반 &gt; 키보드 &gt; 받아쓰기 활성화를 켜 주세요.
          </p>
        </section>
      )}
      {!onShare && (
        <section className="flex flex-col gap-1">
          <h2 className="text-label font-bold text-text-muted">다른 앱의 글과 파일 보내기</h2>
          <p className="text-label text-text-muted">
            이 앱은 아이폰의 공유 목록에 나타나지 않습니다. 글이나 링크는 복사한 뒤 채팅의 입력창을
            길게 눌러 붙여 넣고, 사진과 파일은 입력창의 클립 버튼으로 골라 주세요.
          </p>
        </section>
      )}
    </div>
  );
}
