import type { AppState } from './app-state.js';
import { platformWords } from './platform-words.js';
import { t } from '../messages/index.js';

export interface ConnectionSummary {
  /** `attention`은 사용자가 할 일이 있고, `offline`은 기다리면 저절로 이어집니다. */
  level: 'ready' | 'connecting' | 'offline' | 'attention';
  text: string;
}

/** 폰에서 이 PC를 쓸 수 있는지 한마디로 알립니다. 상단바와 트레이가 함께 씁니다. */
export function connectionSummary({ app, onboarding, relay, claude }: AppState): ConnectionSummary {
  if (onboarding !== 'done')
    return { level: 'attention', text: t('connection-summary.finish-setting-up') };
  switch (relay.status) {
    case 'unregistered':
    case 'locked':
    case 'rejected':
      return { level: 'attention', text: t('connection-summary.register-again') };
    case 'secrets_unavailable':
      return { level: 'attention', text: platformWords[app.platform].secretsUnavailable.label };
    case 'disconnected':
      return { level: 'offline', text: t('connection-summary.disconnected') };
    case 'connecting':
      return { level: 'connecting', text: t('connection-summary.connecting') };
    case 'connected':
  }
  switch (claude.account.status) {
    case 'checking':
      return { level: 'connecting', text: t('connection-summary.connecting') };
    case 'signed_out':
      return { level: 'attention', text: t('connection-summary.sign-in-to-claude') };
    case 'unavailable':
      return { level: 'attention', text: t('connection-summary.claude-cant-run') };
    case 'signed_in':
      return { level: 'ready', text: t('connection-summary.connected') };
  }
}
