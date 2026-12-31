import { currentLanguage } from '@tethercat/i18n';
import { appNameFor } from '../../shared/app-name.js';

export const appName = appNameFor(currentLanguage());
