import { tr } from '@tethercat/protocol';
import type { AppState } from './app-state.js';
import { platformWords } from './platform-words.js';

export interface ConnectionSummary {
  /** `attention`은 사용자가 할 일이 있고, `offline`은 기다리면 저절로 이어집니다. */
  level: 'ready' | 'connecting' | 'offline' | 'attention';
  text: string;
}

/** 폰에서 이 PC를 쓸 수 있는지 한마디로 알립니다. 상단바와 트레이가 함께 씁니다. */
export function connectionSummary({ app, onboarding, relay, claude }: AppState): ConnectionSummary {
  if (onboarding !== 'done')
    return { level: 'attention', text: tr('설정을 마쳐 주세요', 'Finish setting up') };
  switch (relay.status) {
    case 'unregistered':
    case 'locked':
    case 'rejected':
      return { level: 'attention', text: tr('다시 등록 필요', 'Register again') };
    case 'secrets_unavailable':
      return { level: 'attention', text: platformWords[app.platform].secretsUnavailable.label };
    case 'disconnected':
      return { level: 'offline', text: tr('연결 끊김', 'Disconnected') };
    case 'connecting':
      return { level: 'connecting', text: tr('연결하는 중', 'Connecting') };
    case 'connected':
  }
  switch (claude.account.status) {
    case 'checking':
      return { level: 'connecting', text: tr('연결하는 중', 'Connecting') };
    case 'signed_out':
      return { level: 'attention', text: tr('Claude 로그인 필요', 'Sign in to Claude') };
    case 'unavailable':
      return { level: 'attention', text: tr('Claude를 실행할 수 없음', 'Claude can’t run') };
    case 'signed_in':
      return { level: 'ready', text: tr('연결됨', 'Connected') };
  }
}
