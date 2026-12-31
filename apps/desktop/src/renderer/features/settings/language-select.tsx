import { currentLanguage, languageNames, languageSchema } from '@tethercat/i18n';
import { Select } from '@tethercat/ui';
import { desktop, unwrap, useAction } from '../../lib/desktop.js';
import { t } from '../../../messages/index.js';

const options = languageSchema.options.map((value) => ({ value, label: languageNames[value] }));

/** 고르면 앱을 다시 시작합니다. 하던 작업이 있어 취소하면 지금 언어가 그대로 보입니다. */
export function LanguageSelect() {
  const change = useAction((value: string) =>
    unwrap(desktop.changeLanguage({ language: languageSchema.parse(value) })),
  );
  return (
    <Select
      // 다른 언어로 잘못 바꿔도 찾을 수 있게 두 언어로 적습니다.
      label={t('settings.language')}
      hint={t('settings.changing-this-restarts-app-progress')}
      options={options}
      value={currentLanguage()}
      onValueChange={change.run}
    />
  );
}
