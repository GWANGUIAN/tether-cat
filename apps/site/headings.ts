/** 제목 글꼴(학교안심 둥근미소)을 쓰는 부분의 글입니다. `src/landing.css`의 `h1, h2, .brand`와 같습니다. */
export function headingText(html: string): string {
  const headings =
    html.match(/<(h1|h2)\b[\s\S]*?<\/\1\s*>|<a class="brand"[\s\S]*?<\/a\s*>/g) ?? [];
  return headings.join(' ').replace(/<[^>]*>/g, ' ');
}
