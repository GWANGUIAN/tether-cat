import { EyeIcon, EyeSlashIcon, XIcon } from '@phosphor-icons/react';
import { localeTag } from '@tethercat/i18n';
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
import { t } from '../messages/index.js';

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
      <p className="text-label text-text-muted">{t('my-info.once-added-tasks-such')}</p>
      <List variant="card" aria-label={t('my-info.saved-items')}>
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
        label={t('my-info.let-agent-use-my-info')}
        description={t('my-info.when-off-your-info-stays')}
        checked={enabled}
        disabled={!isOnline}
        onCheckedChange={onEnabledChange}
      />
      {sites.length > 0 && (
        <Section
          title={t('my-info.sites-filled-in-without-asking')}
          description={t('my-info.if-you-remove-site-youll')}
        >
          {sites.map((site) => (
            <ListItem
              key={site}
              title={<span className="wrap-anywhere">{site}</span>}
              trailing={
                <IconButton
                  label={t('my-info.remove-site', { site })}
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
        <Section title={t('my-info.recent-use')} description={t('my-info.values-arent-recorded')}>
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
          {t('my-info.delete-all-my-info')}
        </Button>
      )}
    </>
  );
}

const describeUse = ({ site }: MyInfoUse) =>
  site === undefined ? t('my-info.sent-to-claude') : t('my-info.entered-on-site', { site });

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
      description={value === undefined ? t('my-info.not-added') : show(item, value)}
      disabled={disabled}
      onSelect={onEdit}
      chevron
      {...(canReveal && {
        trailing: (
          <IconButton
            label={
              isShown ? t('my-info.hide-label', { label }) : t('my-info.show-label', { label })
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
