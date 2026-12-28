import { CheckSquareIcon, ImageIcon, SquareIcon } from '@phosphor-icons/react';
import type { Element, ElementContent } from 'hast';
import { createContext, memo, useContext, useId, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkGfm from 'remark-gfm';
import { cn } from '../../lib/cn.js';
import { toHttpsUrl } from '../../lib/safe-url.js';
import { stabilizeMarkdown } from '../../lib/stabilize-markdown.js';
import { CopyButton, type CopyAction } from '../copy-button.js';
import { ExternalLink, type OpenLink } from '../external-link.js';
import { TableFrame } from '../table-frame.js';

export interface MarkdownLabels {
  code: string;
  table: string;
  footnotes: string;
  checked: string;
  unchecked: string;
}

interface MarkdownOptions {
  labels: MarkdownLabels;
  copy?: CopyAction | undefined;
  onOpenLink?: OpenLink | undefined;
}

export interface MarkdownProps extends MarkdownOptions {
  children: string;
  /** 글이 아직 도착하는 중입니다. 끝부분의 미완성 기호를 숨깁니다. */
  streaming?: boolean;
  className?: string;
}

const Options = createContext<MarkdownOptions | null>(null);

function useOptions(): MarkdownOptions {
  const options = useContext(Options);
  if (options === null) throw new Error('Markdown 안에서만 쓸 수 있습니다.');
  return options;
}

// 물결표 하나는 "9~10시"처럼 범위로 쓰이므로 취소선으로 보지 않습니다.
const remarkPlugins = [[remarkGfm, { singleTilde: false }], remarkCjkFriendly] satisfies Parameters<
  typeof ReactMarkdown
>[0]['remarkPlugins'];

/**
 * 에이전트의 답변을 그립니다. 답변에는 웹페이지나 메일에서 온 글이 섞일 수 있으므로
 * HTML은 글자 그대로 보이고, 그림은 설명만 보이며, 링크는 https만 열립니다.
 */
export const Markdown = memo(function Markdown({
  children,
  streaming = false,
  className,
  ...options
}: MarkdownProps) {
  const id = useId();
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-3 text-chat',
        streaming &&
          '[&>:last-child:is(p,h2,h3)]:after:motion-breathe [&>:last-child:is(p,h2,h3)]:after:ml-1.5 [&>:last-child:is(p,h2,h3)]:after:inline-block [&>:last-child:is(p,h2,h3)]:after:size-2 [&>:last-child:is(p,h2,h3)]:after:rounded-full [&>:last-child:is(p,h2,h3)]:after:bg-accent',
        className,
      )}
    >
      <Options value={options}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          remarkRehypeOptions={{ clobberPrefix: id, footnoteLabel: options.labels.footnotes }}
          urlTransform={(url) => toHttpsUrl(url)?.href ?? ''}
          components={components}
        >
          {streaming ? stabilizeMarkdown(children) : children}
        </ReactMarkdown>
      </Options>
    </div>
  );
});

const components: Components = {
  h1: Heading,
  h2: Heading,
  h3: Subheading,
  h4: Subheading,
  h5: Subheading,
  h6: Subheading,
  ul: ({ children, className }) => (
    <ul
      className={cn(
        'flex flex-col gap-1 pl-5',
        className?.includes('contains-task-list') ? 'pl-0' : 'list-disc marker:text-control',
      )}
    >
      {children}
    </ul>
  ),
  ol: ({ children, start }) => (
    <ol start={start} className="flex list-decimal flex-col gap-1 pl-6 marker:text-text-muted">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="[&>ol]:mt-1 [&>p+p]:mt-2 [&>ul]:mt-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-2 rounded-md bg-surface-strong px-3.5 py-2.5 text-label">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="border-line" />,
  strong: ({ children }) => <strong className="font-bold">{children}</strong>,
  a: Link,
  img: ({ alt }) => <ImageText alt={alt} />,
  input: TaskMark,
  code: ({ children }) => (
    <code className="rounded-xs bg-surface-strong px-1.5 py-0.5 font-mono text-[0.9em]">
      {children}
    </code>
  ),
  pre: CodeBlock,
  table: Table,
  // 비교표의 왼쪽 위처럼 빈 칸은 제목이 아닙니다.
  th: ({ children, style }) =>
    children === undefined ? (
      // oxlint-disable-next-line jsx-a11y/control-has-associated-label
      <td />
    ) : (
      <th className="text-left" style={style}>
        {children}
      </th>
    ),
  td: ({ children, style }) => <td style={style}>{children}</td>,
};

/** 화면의 제목이 h1이므로 답변 안의 제목은 h2부터 시작합니다. */
function Heading({ children }: { children?: ReactNode }) {
  return <h2 className="text-[1.125rem] leading-snug font-bold not-first:mt-2">{children}</h2>;
}

function Subheading({ children }: { children?: ReactNode }) {
  return <h3 className="font-bold not-first:mt-1">{children}</h3>;
}

function Link({
  href = '',
  children,
  node,
}: {
  href?: string | undefined;
  children?: ReactNode;
  node?: Element | undefined;
}) {
  const { onOpenLink } = useOptions();
  const url = toHttpsUrl(href);
  if (url === null) return <>{children}</>;
  return (
    <ExternalLink url={url} text={node ? textOf(node) : ''} onOpenLink={onOpenLink}>
      {children}
    </ExternalLink>
  );
}

/** 그림을 불러오면 답변을 읽었다는 사실이 바깥 서버에 알려집니다. 그래서 설명만 보여 줍니다. */
function ImageText({ alt }: { alt: string | undefined }) {
  return (
    <span className="text-text-muted">
      <ImageIcon aria-hidden className="mr-1 inline size-[1.1em] align-[-0.15em]" />
      {alt}
    </span>
  );
}

function TaskMark({ checked = false }: { checked?: boolean | undefined }) {
  const { labels } = useOptions();
  const Icon = checked ? CheckSquareIcon : SquareIcon;
  return (
    <>
      <Icon
        aria-hidden
        weight={checked ? 'fill' : 'regular'}
        className={cn(
          'mr-1.5 inline size-5 align-[-0.25em]',
          checked ? 'text-primary-strong' : 'text-control',
        )}
      />
      <span className="sr-only">{checked ? labels.checked : labels.unchecked}</span>
    </>
  );
}

function CodeBlock({ node }: { node?: Element | undefined }) {
  const { labels, copy } = useOptions();
  const text = node ? textOf(node).replace(/\n$/, '') : '';
  return (
    <div className="relative rounded-md bg-surface-strong">
      {/* 옆으로 밀지 않아도 다 읽을 수 있게 긴 줄은 접습니다. */}
      <pre
        className={cn('px-3.5 py-3 font-mono text-caption whitespace-pre-wrap', copy && 'pr-12')}
      >
        <code>{text}</code>
      </pre>
      {copy && (
        <div className="absolute top-1 right-1">
          <CopyButton target={labels.code} text={text} action={copy} />
        </div>
      )}
    </div>
  );
}

function Table({ node, children }: { node?: Element | undefined; children?: ReactNode }) {
  const { labels } = useOptions();
  return (
    <TableFrame label={labels.table} columnCount={node ? countColumns(node) : 1}>
      {children}
    </TableFrame>
  );
}

function countColumns(node: Element): number {
  const cells = node.children.filter((child) => child.type === 'element');
  if (node.tagName === 'tr') return cells.length;
  return cells[0] ? countColumns(cells[0]) : 0;
}

function textOf(node: ElementContent): string {
  if (node.type === 'text') return node.value;
  return node.type === 'element' ? node.children.map(textOf).join('') : '';
}
