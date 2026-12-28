import type { Meta, StoryObj } from '@storybook/react-vite';
import { Markdown, MessageBubble } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { copy, markdownLabels, onCopy } from '../labels.js';
import { Page } from '../layout.js';

const onOpenLink = fn();

const meta = {
  title: '채팅/Markdown',
  component: Markdown,
  args: { labels: markdownLabels, copy, onOpenLink, children: '' },
  render: (args) => (
    <Page>
      <MessageBubble from="assistant">
        <Markdown {...args} />
      </MessageBubble>
    </Page>
  ),
  beforeEach: () => {
    onOpenLink.mockClear();
    onCopy.mockClear();
  },
} satisfies Meta<typeof Markdown>;
export default meta;
type Story = StoryObj<typeof meta>;

const everything = `## 📦 정리한 결과

사진 **248장**을 날짜별로 옮겼습니다. ~~중복 3장~~은 그대로 두었고, 작업은 9~10시 사이에 끝났습니다.
**"여행(2026)"**이라는 폴더를 새로 만들었습니다.

### 옮긴 순서

1. 촬영 날짜 읽기
2. 폴더 만들기
   - \`2026-03\`
   - \`2026-04\`
3. 사진 옮기기

- [x] 원본 확인
- [ ] 중복 지우기

| 폴더 | 사진 | 크기 |
|---|---:|---:|
| 봄 | 120장 | 1.2GB |
| 여름 | 128장 | 1.4GB |

> 원본은 휴지통에 30일 동안 남아 있습니다.

\`\`\`powershell
Get-ChildItem -Path .\\사진 -Recurse | Where-Object { $_.Length -gt 10MB } | Sort-Object Length
\`\`\`

---

자세한 방법은 [사진 정리 안내](https://example.com/photos)나 https://example.com/help 에 있습니다.`;

export const Everything: Story = {
  name: '모든 요소',
  args: { children: everything },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // 조사가 바로 붙어도 굵게 보이고, 물결표 하나는 취소선이 아닙니다.
    await expect(canvas.getByText('"여행(2026)"').tagName).toBe('STRONG');
    await expect(canvasElement.querySelectorAll('del')).toHaveLength(1);
    // 글과 도메인이 다르면 실제 도메인을 함께 보여 줍니다.
    const link = canvas.getByRole('link', { name: /사진 정리 안내/ });
    await expect(link).toHaveTextContent('(example.com)');
    await userEvent.click(link);
    await expect(onOpenLink).toHaveBeenCalledWith('https://example.com/photos');
    await userEvent.click(canvas.getByRole('button', { name: '코드 복사' }));
    await expect(onCopy).toHaveBeenCalledWith(expect.stringContaining('Get-ChildItem'));
  },
};

const hostile = `<script>window.__hacked = true</script>

<img src="https://tracker.invalid/a.png" onerror="window.__hacked = true">

문장 안의 <b onclick="window.__hacked = true">HTML</b>과 <iframe src="https://tracker.invalid"></iframe>

[눌러 보세요](javascript:window.__hacked=true) [대문자](JaVaScRiPt:alert(1)) [자료](data:text/html,<script>alert(1)</script>)
[평문 주소](http://tracker.invalid) [내 파일](file:///C:/Windows)

![추적 그림](https://tracker.invalid/pixel.png) ![][ref]

[https://bank.example](https://evil.invalid/login)

[ref]: https://tracker.invalid/ref.png`;

export const Hostile: Story = {
  name: '위험한 내용을 실행하거나 불러오지 않음',
  args: { children: hostile },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('script, iframe, img, b, [onclick], [onerror]')).toBe(
      null,
    );
    const links = [...canvasElement.querySelectorAll('a')].map((link) => link.href);
    await expect(links).toEqual(['https://evil.invalid/login']);
    // 글로 다른 사이트인 척해도 실제 도메인이 보입니다.
    await expect(within(canvasElement).getByRole('link')).toHaveTextContent('(evil.invalid)');
    await expect(within(canvasElement).getByText('추적 그림')).toBeInTheDocument();
    await expect('__hacked' in window).toBe(false);
    const requests = performance.getEntriesByType('resource').map((entry) => entry.name);
    await expect(requests.filter((url) => url.includes('.invalid'))).toEqual([]);
  },
};

export const Unfinished: Story = {
  name: '완성되지 않은 스트리밍 문장',
  render: (args) => (
    <Page className="gap-3">
      {[
        '굵은 글씨가 **오는 중',
        '코드 `Get-Chi',
        '링크 [안내](https://exam',
        '표가 오는 중입니다.\n\n| 폴더 | 사진 |\n|---',
        '| 폴더 | 사진 |\n|---|---:|\n| 봄 | 12',
        '```ts\nconst total = 1;\n``',
      ].map((source) => (
        <MessageBubble key={source} from="assistant" streaming>
          <Markdown {...args} streaming>
            {source}
          </Markdown>
        </MessageBubble>
      ))}
    </Page>
  ),
};

function Typing({ source, ...args }: { source: string } & Parameters<typeof Markdown>[0]) {
  const [length, setLength] = useState(1);
  const isStreaming = length < source.length;
  useEffect(() => {
    if (!isStreaming) return;
    const timer = setTimeout(() => {
      setLength(length + 4);
    }, 16);
    return () => {
      clearTimeout(timer);
    };
  }, [isStreaming, length]);
  return (
    <MessageBubble from="assistant" streaming={isStreaming}>
      <Markdown {...args} streaming={isStreaming}>
        {source.slice(0, length)}
      </Markdown>
    </MessageBubble>
  );
}

export const Streaming: Story = {
  name: '스트리밍 재생',
  render: (args) => (
    <Page>
      <Typing {...args} source={everything} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const broken = new Set<string>();
    const check = () => {
      for (const node of canvasElement.querySelectorAll('p')) {
        // 표나 강조 기호가 글자 그대로 보인 순간을 모읍니다.
        if (/\||\*\*|~~/.test(node.textContent)) broken.add(node.textContent);
      }
    };
    const observer = new MutationObserver(check);
    observer.observe(canvasElement, { childList: true, subtree: true, characterData: true });
    await within(canvasElement).findByRole('link', { name: /help/ }, { timeout: 15_000 });
    observer.disconnect();
    await expect([...broken]).toEqual([]);
  },
};
