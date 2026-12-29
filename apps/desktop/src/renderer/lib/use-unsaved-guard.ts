import { type FormEvent, useRef } from 'react';

type TextInput = HTMLInputElement | HTMLTextAreaElement;

const isTextInput = (target: EventTarget): target is TextInput =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement &&
    !['search', 'checkbox', 'radio', 'file'].includes(target.type));

/**
 * 적다 만 글이 있으면 대화상자의 바깥을 눌러도 닫히지 않게 합니다. 저장하면 입력란이 사라지므로 화면에
 * 남아 있는 입력란만 봅니다. 상단바를 눌러 창을 옮기거나 내릴 때도 닫지 않습니다.
 */
export function useUnsavedGuard(isBusy = false) {
  const edited = useRef(new Set<TextInput>());
  return {
    onInput: ({ target }: FormEvent) => {
      if (isTextInput(target)) edited.current.add(target);
    },
    onInteractOutside: (event: Event & { detail: { originalEvent: Event } }) => {
      const { target } = event.detail.originalEvent;
      const isTitleBar = target instanceof Element && target.closest('[data-titlebar]') !== null;
      const isUnsaved = [...edited.current].some(
        (input) => input.isConnected && input.value !== '',
      );
      if (isBusy || isTitleBar || isUnsaved) event.preventDefault();
    },
  };
}
