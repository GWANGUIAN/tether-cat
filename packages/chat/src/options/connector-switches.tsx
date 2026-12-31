import { tr } from '@tethercat/i18n';
import type { ConnectorSummary } from '@tethercat/protocol';
import { ConnectorIcon, Switch } from '@tethercat/ui';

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
        {tr(
          '연결한 서비스가 없어요. 연동 화면에서 먼저 연결해 주세요.',
          'No services are connected. Connect one in Connectors first.',
        )}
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
            description: tr(
              '연동 화면에서 다시 연결해야 쓸 수 있어요',
              'Reconnect it in Connectors to use it',
            ),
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
