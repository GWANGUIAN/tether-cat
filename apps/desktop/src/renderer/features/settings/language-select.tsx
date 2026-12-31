import { currentLanguage, languageNames, languageSchema, tr } from '@tethercat/protocol';
import { Select } from '@tethercat/ui';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';

const options = languageSchema.options.map((value) => ({ value, label: languageNames[value] }));

/** 고르면 앱을 다시 시작합니다. 하던 작업이 있어 취소하면 지금 언어가 그대로 보입니다. */
export function LanguageSelect() {
  const change = useAction((value: string) =>
    unwrap(desktop.changeLanguage({ language: languageSchema.parse(value) })),
  );
  return (
    <Select
      // 다른 언어로 잘못 바꿔도 찾을 수 있게 두 언어로 적습니다.
      label={tr('언어 (Language)', 'Language (언어)')}
      hint={tr(
        '바꾸면 앱을 다시 시작합니다. 진행 단계와 Claude의 답변도 이 언어로 나옵니다.',
        'Changing this restarts the app. Progress steps and Claude’s replies use this language too.',
      )}
      options={options}
      value={currentLanguage()}
      onValueChange={change.run}
    />
  );
}
