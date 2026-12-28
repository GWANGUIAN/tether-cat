import { Button, Dialog, DialogContent, DialogTrigger, ScrollArea } from '@tethercat/ui';
import { useState } from 'react';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

export function DiagnosticLogDialog() {
  const [lines, setLines] = useState<string[]>([]);
  const load = useAction(async () => {
    const log = await unwrap(desktop.readLog());
    // 최근 기록부터 보여 줍니다.
    setLines(log.lines.toReversed());
  });
  const openFolder = useAction(() => unwrap(desktop.openLogFolder()));
  return (
    <Dialog onOpenChange={(open) => open && load.run()}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          보기
        </Button>
      </DialogTrigger>
      <DialogContent
        title="진단 로그"
        description="최근 기록이 위에 있습니다."
        closeLabel="닫기"
        className="max-w-2xl"
        footer={
          <Button variant="secondary" onClick={openFolder.run}>
            폴더 열기
          </Button>
        }
      >
        <ScrollArea label="진단 로그 내용" className="h-80 rounded-md bg-surface">
          <pre className="p-4 font-mono text-caption whitespace-pre-wrap">
            {lines.length > 0 ? lines.join('\n') : '기록이 없습니다.'}
          </pre>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
