import type { ConnectorSummary } from '@tethercat/protocol';
import { ConnectorIcon, Switch } from '@tethercat/ui';
import { t } from '../messages/index.js';

export interface ConnectorSwitchesProps {
  connectors: readonly ConnectorSummary[];
  /** 이 채팅에서 켠 연동입니다. */
  selected: readonly string[];
  onChange: (connectorIds: string[]) => void;
}

/** 채팅에서 쓸 연동을 켜고 끕니다. 켜지 않은 연동은 작업에 보이지 않습니다. */
export function ConnectorSwitches({ connectors, selected, onChange }: ConnectorSwitchesProps) {
  const usable = connectors.filter(
    ({ id, status }) => status !== 'disconnected' || selected.includes(id),
  );
  if (usable.length === 0) {
    return (
      <p className="pb-4 text-label text-text-muted">
        {t('options.no-services-are-connected-connect')}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1 pb-2">
      {usable.map(({ id, name, status }) => (
        <Switch
          key={id}
          label={
            <span className="flex items-center gap-2.5">
              <ConnectorIcon id={id} size="sm" />
              {name}
            </span>
          }
          {...(status !== 'connected' && {
            description: t('options.reconnect-it-in-connectors'),
          })}
          checked={selected.includes(id)}
          onCheckedChange={(checked) =>
            onChange(checked ? [...selected, id] : selected.filter((other) => other !== id))
          }
        />
      ))}
    </div>
  );
}
