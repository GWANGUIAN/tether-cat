/**
 * 화면 안에서 실행하는 코드가 쓰는 브라우저 타입입니다. `DOM` 라이브러리를 켜면 함께 읽는 main의 Node 타입과
 * 부딪혀, 쓰는 것만 적습니다.
 */
interface EventOptions {
  bubbles?: boolean;
  cancelable?: boolean;
}
declare class PageEvent {
  readonly type: string;
}
declare class HTMLElement {
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  scrollTop: number;
  click(): void;
  matches(selector: string): boolean;
  querySelector(selector: string): HTMLElement | null;
  closest(selector: string): HTMLElement | null;
  scrollIntoView(options: { block: 'center'; behavior: 'instant' }): void;
  addEventListener(
    type: 'wheel',
    listener: () => void,
    options: { once: boolean; capture: boolean; passive: boolean },
  ): void;
  dispatchEvent(event: PageEvent): boolean;
  getBoundingClientRect(): { top: number; bottom: number; height: number };
}
declare class SVGElement extends HTMLElement {}
declare class DataTransfer {
  readonly items: { add(file: File): void };
}
declare class DragEvent extends PageEvent {
  constructor(type: string, options: EventOptions & { dataTransfer: DataTransfer });
}
declare class ClipboardEvent extends PageEvent {
  constructor(type: string, options: EventOptions & { clipboardData: DataTransfer });
}
declare class KeyboardEvent extends PageEvent {
  constructor(type: string, options: EventOptions & { key: string; isComposing?: boolean });
}
interface Navigator {
  readonly clipboard: { readText(): Promise<string> };
}
declare const document: {
  readonly activeElement: HTMLElement | null;
  readonly documentElement: HTMLElement;
  querySelector(selector: string): HTMLElement | null;
};
declare function requestAnimationFrame(callback: () => void): number;
/** `open-window.ts`가 화면에 넣는 함수입니다. */
declare const window: {
  invokeTest: (method: string, input: unknown) => Promise<unknown>;
  sendTest: (bytes: number[]) => Promise<void>;
  emitTest?: (channel: string, value: unknown) => void;
};
