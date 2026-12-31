import { createMessages } from '@tethercat/i18n';
import en from './en.json' with { type: 'json' };
import ko from './ko.json' with { type: 'json' };

export const t = createMessages({ ko, en });
