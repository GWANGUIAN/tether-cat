import { currentLanguage } from '@tethercat/protocol';
import { appNameFor } from '../../shared/app-name.js';

export const appName = appNameFor(currentLanguage());
