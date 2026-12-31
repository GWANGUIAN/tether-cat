import { constants, copyFile, readFile, realpath, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { type AgentTool, defineAgentTool, FileAccess } from '@tethercat/core';
import { plural, tr } from '@tethercat/protocol';
import { z } from 'zod';
import { attempt, browserError } from '../browser-error.js';
import { describeTarget, fingerprint } from '../page/describe-target.js';
import type { PageSession } from '../session/page-session.js';
import { previewTarget } from './facts.js';
import { refSchema } from './ref.js';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const megabytes = (bytes: number) => `${Math.max(0.1, bytes / 1024 / 1024).toFixed(1)}MB`;

export const createFileTools = (session: PageSession): AgentTool[] => [
  defineAgentTool({
    name: 'browser_upload',
    description:
      '작업 폴더의 파일이나 이번에 내려받은 파일을 웹페이지에 올립니다. 파일 칸이나 파일을 고르는 버튼의 ref를 씁니다. 항상 사용자의 승인을 받습니다.',
    inputSchema: z.object({
      ref: refSchema,
      files: z
        .array(z.string().min(1))
        .min(1)
        .max(10)
        .describe('작업 폴더에서의 위치나 내려받은 파일의 이름입니다.'),
    }),
    kind: 'browser',
    label: tr('파일을 올리는 중', 'Uploading files'),
    inspect: ({ ref, files }, { signal }) =>
      session.run(signal, async () => {
        const page = await session.page();
        const element = await session.find(page, ref);
        const { target } = await describeTarget(element, 'focus');
        const url = page.url();
        const print = fingerprint(target);
        // 승인하는 동안 파일이 바뀌지 않게 지금 읽은 내용을 올립니다.
        const uploads = await readUploads(session, files);
        const base = await previewTarget({ page, target, vault: session.vault });
        return {
          risk: 'send',
          title: tr(
            `파일 ${uploads.length}개를 올릴까요?`,
            `Upload ${plural(uploads.length, 'file')}?`,
          ),
          preview: () => {
            const { facts } = base();
            const added = uploads.map(({ name, buffer }) => ({
              label: tr('파일', 'Files'),
              value: `${name} (${megabytes(buffer.length)})`,
            }));
            return { facts: [...facts, ...added] };
          },
          execute: () =>
            session.run(signal, async () => {
              const current = await session.page();
              const again = await describeTarget(element, 'focus');
              if (current !== page || page.url() !== url || fingerprint(again.target) !== print) {
                throw browserError('확인하는 동안 페이지가 바뀌어 올리지 않았습니다.');
              }
              const action = { approved: 'send', canSubmit: true } as const;
              const text = await session.act(page, action, undefined, async () => {
                if (target.isFile) {
                  await attempt(
                    element.setInputFiles(uploads),
                    '이 칸에 파일을 올리지 못했습니다.',
                  );
                  return;
                }
                const chooser = page.waitForEvent('filechooser', { timeout: 5_000 });
                const [opened] = await attempt(
                  Promise.all([chooser, element.click()]),
                  '누른 곳이 파일을 고르는 버튼이 아닙니다.',
                );
                await opened.setFiles(uploads);
              });
              return { text };
            }),
        };
      }),
  }),
  defineAgentTool({
    name: 'browser_downloads',
    description: '이번 작업에서 내려받은 파일의 목록을 봅니다.',
    inputSchema: z.object({}),
    kind: 'browser',
    risk: 'none',
    label: tr('내려받은 파일을 확인하는 중', 'Checking downloads'),
    execute: async () => ({
      text:
        session.tabs.downloads.map(({ name }) => name).join('\n') || '내려받은 파일이 없습니다.',
    }),
  }),
  defineAgentTool({
    name: 'browser_show_download',
    staysLocal: true,
    description: '내려받은 파일을 사용자의 대화에 보여 줍니다.',
    inputSchema: z.object({ name: z.string().min(1) }),
    kind: 'browser',
    risk: 'none',
    label: tr('내려받은 파일을 보여 주는 중', 'Showing a downloaded file'),
    execute: async ({ name }) => {
      const { path } = findDownload(session, name);
      await session.host.showFile(await realpath(session.downloadDir), basename(path));
      return { text: '사용자의 대화에 파일을 보여 주었습니다.' };
    },
  }),
  defineAgentTool({
    name: 'browser_save_download',
    staysLocal: true,
    description: '내려받은 파일을 작업 폴더에 저장합니다. 이미 있는 파일은 덮어쓰지 않습니다.',
    inputSchema: z.object({
      name: z.string().min(1),
      path: z.string().min(1).describe('작업 폴더에서 저장할 위치입니다. 파일 이름까지 씁니다.'),
    }),
    kind: 'file',
    risk: 'edit',
    label: tr('내려받은 파일을 저장하는 중', 'Saving a downloaded file'),
    execute: async ({ name, path }) => {
      const { path: source } = findDownload(session, name);
      const destination = await new FileAccess(session.host.folder, session.pathRules).resolvePath(
        path,
      );
      if (destination === undefined) {
        throw browserError('작업 폴더 밖에는 저장할 수 없습니다.', 'PATH_NOT_ALLOWED');
      }
      await attempt(
        copyFile(source, destination, constants.COPYFILE_EXCL),
        '저장하지 못했습니다. 같은 이름의 파일이 있거나 폴더가 없습니다.',
      );
      return { text: `${path}에 저장했습니다.` };
    },
  }),
];

function findDownload(session: PageSession, name: string) {
  const found = session.tabs.downloads.findLast((file) => file.name === name);
  if (!found) throw browserError('그 이름으로 내려받은 파일이 없습니다.', 'NOT_FOUND');
  return found;
}

interface Upload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

async function readUploads(session: PageSession, files: readonly string[]): Promise<Upload[]> {
  const access = new FileAccess(session.host.folder, session.pathRules);
  const uploads: Upload[] = [];
  let total = 0;
  for (const file of files) {
    const downloaded = session.tabs.downloads.findLast(({ name }) => name === file);
    const path = downloaded?.path ?? (await access.resolvePath(file));
    if (path === undefined) {
      throw browserError('작업 폴더 밖의 파일은 올릴 수 없습니다.', 'PATH_NOT_ALLOWED');
    }
    const info = await attempt(stat(path), `파일을 찾을 수 없습니다: ${file}`);
    if (!info.isFile()) throw browserError(`파일이 아닙니다: ${file}`);
    total += info.size;
    if (total > MAX_UPLOAD_BYTES) throw browserError('한 번에 20MB까지 올릴 수 있습니다.');
    uploads.push({
      name: downloaded?.name ?? basename(path),
      mimeType: 'application/octet-stream',
      buffer: await readFile(path),
    });
  }
  return uploads;
}
