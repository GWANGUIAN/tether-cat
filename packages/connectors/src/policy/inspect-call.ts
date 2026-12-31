import { type HostedCall, rawPreview, visibleText } from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import type { ApprovalPreview } from '@tethercat/protocol';
import { z } from 'zod';
import type { CatalogEntry, ToolInput } from '../catalog/types.js';
import { formatValue } from './format-value.js';

/** 분류에 쓰는 연동의 정보입니다. 사용자가 추가한 연동은 `tools`가 비어 모두 승인을 받습니다. */
export type ConnectorRules = Pick<CatalogEntry, 'name' | 'tools' | 'off' | 'fields' | 'bodyFields'>;

const inputSchema = z.record(z.string(), z.unknown());

/** 연결해도 쓰지 않는 도구입니다. 승인도 받지 않고 막습니다. */
export const isOff = ({ off = [], tools }: ConnectorRules, tool: string): boolean =>
  off === 'unlisted' ? !Object.hasOwn(tools, tool) : off.includes(tool);

/**
 * 연동 도구의 위험도와 승인 화면을 정합니다. 앱의 목록만 보고 정하며, 서버가 적은 설명이나
 * `readOnlyHint`는 쓰지 않습니다.
 */
export function inspectCall(rules: ConnectorRules, tool: string, rawInput: unknown): HostedCall {
  const rule = Object.hasOwn(rules.tools, tool) ? rules.tools[tool] : undefined;
  const parsed = inputSchema.safeParse(rawInput ?? {});
  const turnedOff = isOff(rules, tool) && {
    refusal: '이 앱에서는 쓰지 않는 도구입니다. 사용자가 서비스에서 직접 해야 합니다.',
  };
  if (!rule || !parsed.success) {
    return {
      risk: 'unknown',
      label: tr(`${rules.name}의 도구를 쓰는 중`, `Using a ${rules.name} tool`),
      title: tr(
        `${rules.name}: ${visibleText(tool)} 실행`,
        `${rules.name}: Run ${visibleText(tool)}`,
      ),
      preview: () => (parsed.success ? describeInput(rules, parsed.data) : rawPreview(rawInput)),
      ...turnedOff,
    };
  }
  const input = parsed.data;
  const refusal = rule.refuse?.(input);
  return {
    risk: typeof rule.risk === 'function' ? rule.risk(input) : rule.risk,
    label: rule.label,
    title: `${rules.name}: ${rule.title ?? tool}`,
    preview: () => describeInput(rules, input),
    ...(refusal !== undefined && { refusal }),
    ...turnedOff,
  };
}

/** 입력을 하나도 빠뜨리지 않고 보여 줍니다. */
function describeInput(
  { fields = {}, bodyFields = [] }: ConnectorRules,
  input: ToolInput,
): ApprovalPreview {
  const shown = Object.entries(input).map(([key, value]) => {
    const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
    const label = typeof field === 'object' ? field.label : (field ?? visibleText(key));
    const text = typeof field === 'object' ? field.format(value) : formatValue(value);
    return { key, label, value: text };
  });
  const bodies = shown.filter(({ key }) => bodyFields.includes(key));
  return {
    facts: shown
      .filter(({ key }) => !bodyFields.includes(key))
      .map(({ label, value }) => ({ label, value })),
    ...(bodies.length > 0 && {
      body:
        bodies.length === 1 && bodies[0]?.key === bodyFields[0]
          ? (bodies[0]?.value ?? '')
          : bodies.map(({ label, value }) => `[${label}]\n${value}`).join('\n\n'),
    }),
  };
}
