import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';

/** 실행 중에 메시지를 더할 수 있는 입력입니다. `end`를 부르면 프로세스가 마무리하고 끝납니다. */
export class InputStream implements AsyncIterable<SDKUserMessage> {
  readonly #messages: SDKUserMessage[] = [];
  #isEnded = false;
  #wake = () => {};

  push(message: SDKUserMessage): void {
    this.#messages.push(message);
    this.#wake();
  }

  end(): void {
    this.#isEnded = true;
    this.#wake();
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<SDKUserMessage, void> {
    for (;;) {
      const message = this.#messages.shift();
      if (message) yield message;
      else if (this.#isEnded) return;
      else {
        await new Promise<void>((resolve) => {
          this.#wake = resolve;
        });
      }
    }
  }
}
