import { tr } from '@tethercat/protocol';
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
          {tr('보기', 'View')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={tr('진단 로그', 'Diagnostic log')}
        description={tr('최근 기록이 위에 있습니다.', 'The newest entries are at the top.')}
        closeLabel={tr('닫기', 'Close')}
        className="max-w-2xl"
        footer={
          <Button variant="secondary" onClick={openFolder.run}>
            {tr('폴더 열기', 'Open folder')}
          </Button>
        }
      >
        <ScrollArea
          label={tr('진단 로그 내용', 'Diagnostic log content')}
          className="h-80 rounded-md bg-surface"
        >
          <pre className="p-4 font-mono text-caption whitespace-pre-wrap">
            {lines.length > 0 ? lines.join('\n') : tr('기록이 없습니다.', 'There are no entries.')}
          </pre>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
