import process from 'node:process';
import { currentLanguage, setLanguage } from '@tethercat/i18n';

/** 시연용 대본은 불러올 때 언어가 정해지므로 테스트 파일보다 먼저 실행합니다. */
setLanguage(process.env['LANDING_LANGUAGE'] === 'en' ? 'en' : 'ko');

/** 시연용 대본과 화면에서 찾을 이름입니다. 앱의 문구가 아니므로 `messages`에 두지 않습니다. */
export const tr = (ko: string, en: string): string => (currentLanguage() === 'ko' ? ko : en);
