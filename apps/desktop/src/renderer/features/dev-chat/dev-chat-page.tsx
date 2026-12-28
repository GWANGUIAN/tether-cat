import { Badge, Button, cn, TextField } from '@tethercat/ui';
import { type SubmitEvent, useEffect, useState } from 'react';
import type { AppState } from '../../../shared/app-state.js';
import type { DevChatRequest, DevChatView } from '../../../shared/dev-chat.js';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

const POLL_MS = 300;

/** 폰 없이 엔진을 확인하는 화면입니다. 개발 실행에서만 보입니다. */
export function DevChatPage({ state }: { state: AppState }) {
  const [view, setView] = useState<DevChatView>({ rooms: [] });
  const [selectedId, setSelectedId] = useState<string>();
  const request = async (input: DevChatRequest) => setView(await unwrap(desktop.devChat(input)));
  const create = useAction(async (workspaceId?: string) => {
    await request({ action: 'create', ...(workspaceId !== undefined && { workspaceId }) });
    setSelectedId(undefined);
  });

  useEffect(() => {
    const timer = setInterval(() => {
      // 다음 차례에 다시 읽으므로 한 번 실패해도 알리지 않습니다.
      unwrap(desktop.devChat({ action: 'read' })).then(setView, () => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, []);

  const room = view.rooms.find(({ id }) => id === selectedId) ?? view.rooms[0];
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => create.run()}>
          새 방
        </Button>
        {state.workspaces.map(({ id, name }) => (
          <Button key={id} size="sm" variant="secondary" onClick={() => create.run(id)}>
            {`새 방: ${name}`}
          </Button>
        ))}
      </div>
      <nav aria-label="채팅방" className="flex flex-col gap-1">
        {view.rooms.map(({ id, title, status }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSelectedId(id)}
            className={cn(
              'pressable focus-ring flex items-center justify-between rounded-md px-3 py-2 text-left text-label',
              id === room?.id && 'bg-primary-soft text-primary-strong',
            )}
          >
            {title}
            <Badge>{status}</Badge>
          </button>
        ))}
      </nav>
      {room && <Room key={room.id} room={room} request={request} />}
    </>
  );
}

function Room({
  room,
  request,
}: {
  room: DevChatView['rooms'][number];
  request: (input: DevChatRequest) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const roomId = room.id;
  const act = useAction(request);
  const send = (delivery: 'next' | 'now') => {
    if (text.trim() === '') return;
    act.run({ action: 'send', roomId, text, delivery });
    setText('');
  };
  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    send('next');
  };
  return (
    <section aria-label="대화" className="flex flex-col gap-3">
      {room.lines.map(({ id, kind, text: line }) => (
        <p
          key={id}
          className={cn(
            'whitespace-pre-wrap',
            kind === 'user' && 'self-end rounded-md bg-primary-soft px-3 py-2',
            kind === 'run' && 'text-label text-text-muted',
          )}
        >
          {line}
        </p>
      ))}
      {room.partial !== '' && <p className="whitespace-pre-wrap opacity-70">{room.partial}</p>}
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <TextField
          label="메시지"
          hideLabel
          placeholder="메시지나 새 이름"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm">
            보내기
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => send('now')}>
            지금 바로 반영
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => act.run({ action: 'interrupt', roomId })}
          >
            중단
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              if (text.trim() !== '') act.run({ action: 'rename', roomId, title: text });
              setText('');
            }}
          >
            이 글로 이름 바꾸기
          </Button>
        </div>
      </form>
    </section>
  );
}
