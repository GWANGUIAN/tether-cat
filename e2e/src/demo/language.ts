import process from 'node:process';
import { setLanguage } from '@tethercat/protocol/language';

/** 시연용 대본은 불러올 때 언어가 정해지므로 테스트 파일보다 먼저 실행합니다. */
setLanguage(process.env['LANDING_LANGUAGE'] === 'en' ? 'en' : 'ko');
