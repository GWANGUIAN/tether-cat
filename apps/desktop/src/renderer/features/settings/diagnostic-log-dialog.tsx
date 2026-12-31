import { Button, Dialog, DialogContent, DialogTrigger, ScrollArea } from '@tethercat/ui';
import { useState } from 'react';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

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
          {t('settings.view')}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={t('settings.diagnostic-log')}
        description={t('settings.newest-entries-are-at-top')}
        closeLabel={t('settings.close')}
        className="max-w-2xl"
        footer={
          <Button variant="secondary" onClick={openFolder.run}>
            {t('settings.open-folder')}
          </Button>
        }
      >
        <ScrollArea
          label={t('settings.diagnostic-log-content')}
          className="h-80 rounded-md bg-surface"
        >
          <pre className="p-4 font-mono text-caption whitespace-pre-wrap">
            {lines.length > 0 ? lines.join('\n') : t('settings.there-are-no-entries')}
          </pre>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
