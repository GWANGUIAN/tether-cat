import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type Authorization,
  type BrowserSession,
  runAgentTool,
  type SecretOutcome,
  type SecretRequest,
  systemClock,
  type ToolRequest,
} from '@tethercat/core';
import type { ApprovalPreview } from '@tethercat/protocol';
import { PlaywrightBrowser } from '../playwright-browser.js';
import type { TestSite } from './test-site.js';

interface AskedApproval {
  risk: ToolRequest['risk'];
  title: string;
  preview: ApprovalPreview;
}

interface Answers {
  approve: (asked: AskedApproval) => Promise<Authorization>;
  secrets: (request: SecretRequest) => Promise<SecretOutcome>;
  question: () => Promise<string>;
}

/** 화면 없는 Chromium으로 도구를 부르고, 승인과 입력을 대신합니다. */
export async function startDriver(site: TestSite) {
  const root = await mkdtemp(join(tmpdir(), 'tethercat-browser-'));
  const folder = await mkdtemp(join(tmpdir(), 'tethercat-work-'));
  const { port } = new URL(site.url);
  const browser = new PlaywrightBrowser({
    profileDir: join(root, 'profile'),
    downloadDir: join(root, 'downloads'),
    clock: systemClock,
    blockedSites: () => ['blocked.localhost'],
    testing: {
      trustedOrigins: [site.url, site.otherUrl, `http://blocked.localhost:${port}`],
      launch: {
        // CI가 설치하는 화면 없는 Chromium입니다. 실제 Chrome으로도 시험할 수 있습니다.
        channel: process.env['TETHERCAT_TEST_CHANNEL'],
        headless: true,
        chromiumSandbox: process.platform === 'win32',
      },
    },
  });
  const state = {
    approvals: [] as AskedApproval[],
    secretRequests: [] as SecretRequest[],
    images: [] as Uint8Array[],
    files: [] as string[],
    questions: [] as string[],
    /** 도구가 돌려준 모든 글입니다. Claude가 보는 내용과 같습니다. */
    seen: [] as string[],
  };
  const answers: Answers = {
    approve: async () => ({ outcome: 'denied' }),
    secrets: async () => ({ outcome: 'cancelled' }),
    question: async () => '다 했어요',
  };
  const openSession = () =>
    browser.open({
      folder,
      requestSecrets: async (request) => {
        state.secretRequests.push(request);
        return answers.secrets(request);
      },
      askQuestions: async ({ questions }) => {
        state.questions.push(questions[0]?.text ?? '');
        return { outcome: 'answered', answers: { done: [await answers.question()] } };
      },
      showImage: async (jpeg) => void state.images.push(jpeg),
      showFile: async (_, path) => void state.files.push(path),
    });
  const caller =
    (session: BrowserSession, signal = new AbortController().signal) =>
    async (name: string, input: unknown = {}): Promise<string> => {
      const tool = session.tools.find((candidate) => candidate.name === name);
      if (!tool) throw new Error(`없는 도구입니다: ${name}`);
      const { text } = await runAgentTool(tool, input, {
        signal,
        authorize: async ({ risk, title, preview }) => {
          if (risk === 'none') return { outcome: 'allowed' };
          const asked = { risk, title, preview: await preview() };
          state.approvals.push(asked);
          return answers.approve(asked);
        },
      });
      state.seen.push(text);
      return text;
    };
  return {
    browser,
    folder,
    state,
    answers,
    openSession,
    caller,
    stop: async () => {
      await browser.stop();
      await rm(root, { recursive: true, force: true, maxRetries: 5 });
      await rm(folder, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

/** 화면 글에서 역할과 이름으로 ref를 찾습니다. 예: `button "Login"` */
export function refOf(snapshot: string, what: string): string {
  const line = snapshot.split('\n').find((candidate) => candidate.includes(what));
  const ref = /\[ref=(\w+)\]/.exec(line?.slice(line.indexOf(what)) ?? '')?.[1];
  if (ref === undefined) throw new Error(`${what}이 없습니다.\n${snapshot}`);
  return ref;
}
