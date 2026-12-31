import { currentLanguage, languageNames } from '@tethercat/protocol';
import { Button } from '@tethercat/ui';
import { changeLanguage } from './language.js';

/** 설정을 열 수 없는 첫 화면에서 다른 언어로 바꿉니다. 바꿀 언어의 이름을 그 언어로 적습니다. */
export function LanguageToggle() {
  const other = currentLanguage() === 'ko' ? 'en' : 'ko';
  return (
    <Button variant="ghost" size="sm" lang={other} onClick={() => changeLanguage(other)}>
      {languageNames[other]}
    </Button>
  );
}
