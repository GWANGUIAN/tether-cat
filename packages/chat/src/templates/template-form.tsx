import { errorMessage } from '../errors.js';
import { createId } from '@tethercat/client';
import { type Snapshot, type Template, templateBlanks } from '@tethercat/protocol';
import { Banner, Button, TextArea, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { ConnectorSwitches } from '../options/connector-switches.js';
import { FolderSelect } from '../options/folder-select.js';
import { t } from '../messages/index.js';

const MAX_NAME = 60;
const MAX_TEXT = 4000;

export interface TemplateFormProps {
  /** 없으면 새로 만듭니다. */
  template: Template | undefined;
  workspaces: Snapshot['workspaces'];
  connectors: Snapshot['connectors'];
  isOnline: boolean;
  onSave: (template: Template) => Promise<void>;
  /** 있으면 지우는 버튼을 보여 줍니다. */
  onDelete?: () => void;
}

/** 자주 쓰는 지시를 만들거나 고칩니다. */
export function TemplateForm({
  template,
  workspaces,
  connectors,
  isOnline,
  onSave,
  onDelete,
}: TemplateFormProps) {
  const [name, setName] = useState(template?.name ?? '');
  const [text, setText] = useState(template?.text ?? '');
  const [workspaceId, setWorkspaceId] = useState(template?.workspaceId);
  const [connectorIds, setConnectorIds] = useState(template?.connectorIds ?? []);
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const blanks = templateBlanks(text);

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError(undefined);
    try {
      await onSave({
        id: template?.id ?? createId(),
        name: name.trim(),
        text: text.trim(),
        connectorIds: connectorIds.filter((used) => connectors.some(({ id }) => id === used)),
        ...(workspaceId !== undefined && { workspaceId }),
      });
    } catch (reason) {
      setError(errorMessage(reason));
      setIsSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-5 pb-2" onSubmit={(event) => void save(event)}>
      <TextField
        label={t('templates.name')}
        placeholder={t('templates.check-weather')}
        value={name}
        maxLength={MAX_NAME}
        onChange={(event) => setName(event.target.value)}
      />
      <TextArea
        label={t('templates.request')}
        placeholder={t('templates.tell-me-this-weeks-weather')}
        hint={
          blanks.length === 0
            ? t('templates.put-braces-around-parts')
            : t('templates.blanks-to-fill-in-each', { blanks: blanks.join(', ') })
        }
        value={text}
        maxLength={MAX_TEXT}
        onChange={(event) => setText(event.target.value)}
      />
      <FolderSelect
        workspaces={workspaces}
        value={workspaceId}
        noneLabel={t('templates.not-set')}
        hint={t('templates.new-chats-with-this-request')}
        onChange={setWorkspaceId}
      />
      {connectors.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="px-1 text-label font-semibold">
            {t('templates.connectors-to-turn-on')}
          </legend>
          <ConnectorSwitches
            connectors={connectors}
            selected={connectorIds}
            onChange={setConnectorIds}
          />
        </fieldset>
      )}
      {error !== undefined && <Banner tone="danger" role="alert" title={error} />}
      <Button
        type="submit"
        block
        loading={isSaving}
        disabled={!isOnline || name.trim() === '' || text.trim() === ''}
      >
        {t('templates.save')}
      </Button>
      {onDelete && (
        <Button variant="secondary" block disabled={!isOnline} onClick={onDelete}>
          {t('templates.delete')}
        </Button>
      )}
    </form>
  );
}
