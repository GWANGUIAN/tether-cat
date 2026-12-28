import { EmptyState, Mascot } from '@tethercat/ui';

/** 연동 목록은 S13에서 만듭니다. */
export function ConnectorsPage() {
  return (
    <EmptyState
      image={<Mascot pose="connectors" size={140} />}
      title="연동을 준비하고 있어요"
      description="메일이나 캘린더 같은 서비스를 이곳에서 연결하게 됩니다."
    />
  );
}
