import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, ConnectorTile, DeviceTile, List, WorkspaceTile } from '@tethercat/ui';
import { fn } from 'storybook/test';
import { Page, Specimen } from '../layout.js';

const meta = { title: '에이전트/연결 항목' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const column = 'flex-col flex-nowrap items-stretch';

function ReconnectButton() {
  return (
    <Button size="sm" variant="secondary" onClick={fn()}>
      다시 연결
    </Button>
  );
}

export const Tiles: Story = {
  name: 'ConnectorTile, WorkspaceTile, DeviceTile',
  render: () => (
    <Page>
      <Specimen name="ConnectorTile" className={column}>
        <List variant="card">
          <ConnectorTile
            id="google-gmail"
            name="Gmail"
            description="메일을 찾고 보냅니다"
            status="connected"
            statusLabel="연결됨"
            onSelect={fn()}
          />
          <ConnectorTile
            id="google-calendar"
            name="캘린더"
            description="일정을 확인하고 추가합니다"
            status="attention"
            statusLabel="다시 연결 필요"
            action={<ReconnectButton />}
          />
          <ConnectorTile
            id="notion"
            name="노션"
            status="disconnected"
            statusLabel="연결 안 됨"
            note="확인 전"
            onSelect={fn()}
          />
        </List>
      </Specimen>
      <Specimen name="WorkspaceTile" className={column}>
        <List variant="card">
          <WorkspaceTile
            name="사진"
            path="D:\사진\2026"
            status="connected"
            statusLabel="사용 가능"
            onSelect={fn()}
          />
          <WorkspaceTile
            name="블로그"
            path="D:\글\블로그"
            status="attention"
            statusLabel="찾을 수 없음"
          />
          <WorkspaceTile
            name="보관함"
            path="E:\보관함"
            status="disconnected"
            statusLabel="사용 안 함"
          />
        </List>
      </Specimen>
      <Specimen name="DeviceTile" className={column}>
        <List variant="card">
          <DeviceTile
            kind="pc"
            name="거실 PC"
            lastSeen="지금 접속 중"
            status="connected"
            statusLabel="연결됨"
          />
          <DeviceTile
            kind="phone"
            name="내 폰"
            lastSeen="5분 전 접속"
            status="disconnected"
            statusLabel="연결 안 됨"
          />
          <DeviceTile
            kind="phone"
            name="예전 폰"
            status="attention"
            statusLabel="다시 연결 필요"
            action={<ReconnectButton />}
          />
        </List>
      </Specimen>
    </Page>
  ),
};
