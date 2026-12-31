import { EyeIcon, EyeSlashIcon, XIcon } from '@phosphor-icons/react';
import { localeTag, tr } from '@tethercat/i18n';
import {
  formatMyInfo,
  maskMyInfo,
  MY_INFO_ITEMS,
  type MyInfo,
  type MyInfoItem,
  myInfoLabels,
  type MyInfoUse,
} from '@tethercat/protocol';
import { Button, IconButton, List, ListItem, Switch } from '@tethercat/ui';
import { type ReactNode, useId, useState } from 'react';

const usedAt = new Intl.DateTimeFormat(localeTag(), {
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export interface MyInfoOverviewProps {
  info: MyInfo;
  isOnline: boolean;
  onEdit: (item: MyInfoItem) => void;
  onDeleteAll: () => void;
  onEnabledChange: (enabled: boolean) => void;
  onForgetSite: (site: string) => void;
}

export function MyInfoOverview({
  info: { enabled, values, sites, uses },
  isOnline,
  onEdit,
  onDeleteAll,
  onEnabledChange,
  onForgetSite,
}: MyInfoOverviewProps) {
  const isEmpty = Object.values(values).every((value) => value === undefined);
  return (
    <>
      <p className="text-label text-text-muted">
        {tr(
          '등록해 두면 예약처럼 필요한 일에서 다시 묻지 않고 씁니다. 원하는 항목만 등록해도 됩니다.',
          'Once added, tasks such as bookings can use it without asking you again. Add only the items you want.',
        )}
      </p>
      <List variant="card" aria-label={tr('등록한 항목', 'Saved items')}>
        {MY_INFO_ITEMS.map((item) => (
          <ItemRow
            key={item}
            item={item}
            value={values[item]}
            disabled={!isOnline}
            onEdit={() => onEdit(item)}
          />
        ))}
      </List>
      <Switch
        label={tr('에이전트가 내 정보 사용', 'Let the agent use my info')}
        description={tr(
          '끄면 등록한 값은 PC에 남지만 에이전트가 쓰지 않습니다.',
          'When off, your info stays on your PC but the agent doesn’t use it.',
        )}
        checked={enabled}
        disabled={!isOnline}
        onCheckedChange={onEnabledChange}
      />
      {sites.length > 0 && (
        <Section
          title={tr('묻지 않고 입력하는 사이트', 'Sites filled in without asking')}
          description={tr(
            '지우면 다음에 입력할 때 다시 묻습니다. 양식을 보낼 때는 언제나 묻습니다.',
            'If you remove a site, you’ll be asked next time. Submitting a form always asks.',
          )}
        >
          {sites.map((site) => (
            <ListItem
              key={site}
              title={<span className="wrap-anywhere">{site}</span>}
              trailing={
                <IconButton
                  label={tr(`${site} 지우기`, `Remove ${site}`)}
                  icon={<XIcon weight="bold" />}
                  size="sm"
                  disabled={!isOnline}
                  onClick={() => onForgetSite(site)}
                />
              }
            />
          ))}
        </Section>
      )}
      {uses.length > 0 && (
        <Section
          title={tr('최근에 쓴 기록', 'Recent use')}
          description={tr('값은 기록하지 않습니다.', 'Values aren’t recorded.')}
        >
          {uses.map((use, index) => (
            <ListItem
              key={`${use.ts}-${index}`}
              title={use.items.map((item) => myInfoLabels[item]).join(', ')}
              description={<span className="wrap-anywhere">{describeUse(use)}</span>}
              meta={usedAt.format(use.ts)}
            />
          ))}
        </Section>
      )}
      {!isEmpty && (
        <Button variant="secondary" disabled={!isOnline} onClick={onDeleteAll}>
          {tr('내 정보 모두 지우기', 'Delete all my info')}
        </Button>
      )}
    </>
  );
}

const describeUse = ({ site }: MyInfoUse) =>
  site === undefined
    ? tr('Claude에 전달함', 'Sent to Claude')
    : tr(`${site}에 입력함`, `Entered on ${site}`);

function ItemRow({
  item,
  value,
  disabled,
  onEdit,
}: {
  item: MyInfoItem;
  value: string | undefined;
  disabled: boolean;
  onEdit: () => void;
}) {
  const [isShown, setIsShown] = useState(false);
  const label = myInfoLabels[item];
  // 이름은 가리지 않으므로 보기 버튼도 없습니다.
  const canReveal = value !== undefined && maskMyInfo(item, value) !== formatMyInfo(item, value);
  const show = isShown ? formatMyInfo : maskMyInfo;
  return (
    <ListItem
      title={label}
      description={value === undefined ? tr('등록하지 않음', 'Not added') : show(item, value)}
      disabled={disabled}
      onSelect={onEdit}
      chevron
      {...(canReveal && {
        trailing: (
          <IconButton
            label={
              isShown
                ? tr(`${label} 가리기`, `Hide ${label}`)
                : tr(`${label} 보기`, `Show ${label}`)
            }
            icon={isShown ? <EyeSlashIcon /> : <EyeIcon />}
            size="sm"
            onClick={() => setIsShown(!isShown)}
          />
        ),
      })}
    />
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="flex flex-col gap-2">
      <h3 id={id} className="px-1 text-label font-semibold">
        {title}
      </h3>
      <p className="px-1 text-caption text-text-muted">{description}</p>
      <List variant="card" aria-labelledby={id}>
        {children}
      </List>
    </section>
  );
}
