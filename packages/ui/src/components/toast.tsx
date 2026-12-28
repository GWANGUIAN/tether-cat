import { XIcon } from '@phosphor-icons/react';
import { Toast as Primitive } from 'radix-ui';
import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';
import type { Tone } from '../lib/variants.js';
import { Button } from './button.js';
import { IconButton } from './icon-button.js';
import { ToneIcon } from './tone-icon.js';

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: Tone;
  action?: { label: string; onSelect: () => void };
  /** 사라질 때까지의 시간(ms)입니다. 마우스를 올리거나 포커스가 있으면 멈춥니다. */
  duration?: number;
}

export interface ToastProviderProps {
  /** 화면 낭독기가 알림마다 먼저 읽는 말입니다. */
  label: string;
  /** 알림이 모이는 영역의 이름입니다. */
  regionLabel: string;
  closeLabel: string;
  children: ReactNode;
}

interface ToastEntry extends ToastOptions {
  id: number;
  open: boolean;
}

const MAX_VISIBLE = 3;

const ToastContext = createContext<((options: ToastOptions) => void) | null>(null);

/** 짧은 결과를 알릴 때 씁니다. 사용자가 답해야 하는 일은 사라지지 않는 `Banner`나 `AlertDialog`로 알립니다. */
export function useToast(): (options: ToastOptions) => void {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast는 ToastProvider 안에서만 쓸 수 있습니다.');
  return show;
}

export function ToastProvider({ label, regionLabel, closeLabel, children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<readonly ToastEntry[]>([]);
  const nextId = useRef(0);

  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    // 닫힌 알림은 사라지는 모션이 끝나도록 남겨 두었다가 다음 알림이 올 때 정리합니다.
    setToasts((current) => [
      ...current.filter((toast) => toast.open).slice(1 - MAX_VISIBLE),
      { ...options, id, open: true },
    ]);
  }, []);

  const close = (id: number) => {
    setToasts((current) =>
      current.map((toast) => (toast.id === id ? { ...toast, open: false } : toast)),
    );
  };

  return (
    <ToastContext value={show}>
      <Primitive.Provider label={label} swipeDirection="right">
        {children}
        {toasts.map((toast) => (
          <ToastItem
            key={toast.id}
            toast={toast}
            closeLabel={closeLabel}
            onClose={() => {
              close(toast.id);
            }}
          />
        ))}
        <Primitive.Viewport
          label={regionLabel}
          className="fixed inset-x-0 top-(--titlebar-height,0px) z-60 mx-auto flex w-full max-w-md flex-col gap-2 p-4 pt-[max(16px,env(safe-area-inset-top))] outline-none empty:hidden md:top-auto md:right-0 md:bottom-0 md:mx-0 md:ml-auto"
        />
      </Primitive.Provider>
    </ToastContext>
  );
}

function ToastItem({
  toast,
  closeLabel,
  onClose,
}: {
  toast: ToastEntry;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <Primitive.Root
      open={toast.open}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      type={toast.tone === 'danger' ? 'foreground' : 'background'}
      className="motion-toast focus-ring squircle flex items-start gap-3 rounded-card bg-elevated py-2 pr-2 pl-4 text-text shadow-float"
      {...(toast.duration !== undefined && { duration: toast.duration })}
    >
      <ToneIcon tone={toast.tone ?? 'neutral'} />
      <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3">
        <div className="min-w-0 flex-1 basis-40 py-2.75">
          <Primitive.Title className="text-label font-semibold">{toast.title}</Primitive.Title>
          {toast.description !== undefined && (
            <Primitive.Description className="text-caption text-text-muted">
              {toast.description}
            </Primitive.Description>
          )}
        </div>
        {toast.action && (
          <Primitive.Action altText={toast.action.label} asChild onClick={toast.action.onSelect}>
            <Button variant="secondary" size="sm" className="my-1">
              {toast.action.label}
            </Button>
          </Primitive.Action>
        )}
      </div>
      <Primitive.Close asChild>
        <IconButton label={closeLabel} icon={<XIcon weight="bold" />} className="text-text-muted" />
      </Primitive.Close>
    </Primitive.Root>
  );
}
