import type { ConnectorService } from '@tethercat/connectors';
import type { AppSettings } from '@tethercat/core';
import type { AppState } from '../../shared/app-state.js';
import { describeCommand } from './local-command.js';

/** PC 화면에 보일 연동의 상태입니다. 등록한 앱의 ID와 비밀번호는 넣지 않습니다. */
export const describeConnectors = (
  connectors: ConnectorService,
  { customConnectors }: AppSettings,
): AppState['connectors'] => ({
  items: connectors.list(),
  custom: customConnectors.map(({ id, target }) => ({
    id,
    target: target.kind === 'remote' ? target.url : describeCommand(target),
  })),
  clients: connectors.clients().map(({ group, name, help, isRegistered, connectorIds }) => ({
    group,
    name,
    help: [...help],
    registered: isRegistered,
    connectorIds,
  })),
});
