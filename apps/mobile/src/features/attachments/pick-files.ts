export type FileSource = 'camera' | 'photos' | 'files';

/**
 * 폰의 카메라나 파일 선택 창을 엽니다. 버튼을 누른 직후에 불러야 합니다. 고르는 동안 앱이 잠겨 화면이
 * 사라져도 고른 파일을 받을 수 있게 화면과 따로 만듭니다.
 */
export function pickFiles(source: FileSource, onPick: (files: File[]) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.hidden = true;
  input.multiple = source !== 'camera';
  if (source !== 'files') input.accept = 'image/*';
  if (source === 'camera') input.setAttribute('capture', 'environment');
  input.dataset['source'] = source;
  const close = () => input.remove();
  input.addEventListener('change', () => {
    close();
    onPick([...(input.files ?? [])]);
  });
  input.addEventListener('cancel', close);
  // iOS는 화면에 붙어 있는 입력만 확실하게 알려 줍니다.
  document.body.append(input);
  input.click();
}
