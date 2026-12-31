import { tr } from '@tethercat/protocol';
import { Button } from '@tethercat/ui';
import jsQR from 'jsqr';
import { useEffect, useEffectEvent, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useBack } from '../../lib/back-stack.js';
import type { QrScan } from '../platform.js';

/** 카메라가 준비된 뒤에 화면을 덮습니다. 끝나거나 닫으면 카메라를 끕니다. */
export async function scanQr(): Promise<QrScan> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch {
    // 허용하지 않았거나 카메라가 없습니다. 코드로 연결합니다.
    return { status: 'unavailable' };
  }
  const container = document.body.appendChild(document.createElement('div'));
  const behind = document.querySelector('#root');
  behind?.toggleAttribute('inert', true);
  const root = createRoot(container);
  const result = await new Promise<QrScan>((resolve) => {
    root.render(<QrScanner stream={stream} onEnd={resolve} />);
  });
  root.unmount();
  container.remove();
  behind?.toggleAttribute('inert', false);
  for (const track of stream.getTracks()) track.stop();
  return result;
}

const SCAN_INTERVAL_MS = 120;
/** 해독할 그림의 한 변입니다. 더 크면 느리고, 작으면 멀리 있는 QR을 읽지 못합니다. */
const SCAN_SIZE = 640;

function QrScanner({ stream, onEnd }: { stream: MediaStream; onEnd: (scan: QrScan) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const end = useEffectEvent(onEnd);
  const cancel = () => onEnd({ status: 'cancelled' });
  useBack(true, cancel);

  useEffect(() => {
    const element = video.current;
    if (!element) return undefined;
    element.srcObject = stream;
    const canvas = document.createElement('canvas');
    canvas.width = SCAN_SIZE;
    canvas.height = SCAN_SIZE;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    // 앱을 내렸거나 다른 앱이 카메라를 가져가면 멈춘 화면이 남으므로 닫습니다.
    const stopped = () => end({ status: 'cancelled' });
    const [track] = stream.getVideoTracks();
    track?.addEventListener('ended', stopped);
    element.play().catch(() => end({ status: 'unavailable' }));
    const timer = setInterval(() => {
      const { videoWidth: width, videoHeight: height } = element;
      if (!context || width === 0) return;
      // 화면에 보이는 가운데의 정사각형만 읽습니다.
      const side = Math.min(width, height);
      const [left, top] = [(width - side) / 2, (height - side) / 2];
      context.drawImage(element, left, top, side, side, 0, 0, SCAN_SIZE, SCAN_SIZE);
      const { data } = context.getImageData(0, 0, SCAN_SIZE, SCAN_SIZE);
      const found = jsQR(data, SCAN_SIZE, SCAN_SIZE, { inversionAttempts: 'dontInvert' });
      if (found?.data) end({ status: 'scanned', text: found.data });
    }, SCAN_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      track?.removeEventListener('ended', stopped);
    };
  }, [stream]);

  return (
    <dialog
      open
      aria-modal="true"
      aria-label={tr('QR 스캔', 'Scan QR')}
      className="fixed inset-0 z-50 m-0 flex size-full max-h-none max-w-none border-0 flex-col items-center justify-between bg-black px-6 pt-[max(32px,env(safe-area-inset-top))] pb-[max(32px,env(safe-area-inset-bottom))] text-white"
    >
      <video
        ref={video}
        playsInline
        muted
        aria-hidden
        className="absolute inset-0 size-full object-cover"
      />
      <p className="relative rounded-control bg-black/60 px-5 py-2.5 text-label font-semibold">
        {tr('PC 화면의 QR을 비춰 주세요', 'Point at the QR on your PC')}
      </p>
      <div
        aria-hidden
        className="squircle relative aspect-square w-full max-w-72 rounded-sheet border-4 border-white"
      />
      <Button size="lg" variant="secondary" className="relative" autoFocus onClick={cancel}>
        {tr('닫기', 'Close')}
      </Button>
    </dialog>
  );
}
