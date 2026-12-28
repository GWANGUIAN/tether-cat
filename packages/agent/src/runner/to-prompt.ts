import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import type { AgentInput } from '@tethercat/core';

type Content = SDKUserMessage['message']['content'];

/** 지시를 한 메시지로 묶습니다. 사진은 그 사진을 보낸 지시 바로 앞에 둡니다. */
export function toPrompt(inputs: readonly AgentInput[]): Content {
  if (inputs.every(({ images = [] }) => images.length === 0)) {
    return escapeCommand(inputs.map(toText).join('\n\n'));
  }
  return inputs.flatMap((input) => {
    const text = escapeCommand(toText(input));
    return [
      ...(input.images ?? []).map(({ mime, data }) => ({
        type: 'image' as const,
        source: {
          type: 'base64' as const,
          media_type: mime,
          data: Buffer.from(data).toString('base64'),
        },
      })),
      // 빈 글은 API가 거부합니다.
      ...(text.trim() === '' ? [] : [{ type: 'text' as const, text }]),
    ];
  });
}

function toText({ text, images = [], files = [] }: AgentInput): string {
  if (files.length === 0) return text;
  const list = files.map((path) => `- ${path}`).join('\n');
  // 파일 목록만 적으면 사진도 파일로 열어야 한다고 여겨 보지 못했다고 답할 때가 있습니다.
  const photos =
    images.length > 0
      ? `\n\n[첨부한 사진 ${images.length}장은 이 메시지에 들어 있습니다. 파일로 열지 말고 바로 보세요.]`
      : '';
  return `${text}${photos}\n\n[첨부한 파일. 작업 폴더에 저장돼 있습니다.]\n${list}`.trimStart();
}

/** SDK는 `/`로 시작하는 글을 명령으로 보고 Claude에게 전달하지 않습니다. 앞에 줄을 바꾸면 글로 봅니다. */
const escapeCommand = (text: string) => (text.startsWith('/') ? `\n${text}` : text);
