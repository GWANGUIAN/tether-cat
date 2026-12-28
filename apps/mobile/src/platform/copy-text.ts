/** 버튼을 누른 직후에 불러야 합니다. WebView와 브라우저가 같은 방법을 씁니다. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
