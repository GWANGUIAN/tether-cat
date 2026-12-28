import { airtable } from './airtable.js';
import { asana } from './asana.js';
import { atlassian } from './atlassian.js';
import { canva } from './canva.js';
import { cloudflare } from './cloudflare.js';
import { figma } from './figma.js';
import { github } from './github.js';
import { gmail } from './gmail.js';
import { googleCalendar } from './google-calendar.js';
import { googleDrive } from './google-drive.js';
import { kakaotalk } from './kakaotalk.js';
import { linear } from './linear.js';
import { notion } from './notion.js';
import { sentry } from './sentry.js';
import { slack } from './slack.js';
import { stripe } from './stripe.js';
import { supabase } from './supabase.js';
import { todoist } from './todoist.js';
import type { CatalogEntry } from './types.js';
import { vercel } from './vercel.js';

/** 연동 목록입니다. 항목을 더하면 화면과 실행기에 모두 나타납니다. */
export const catalog: readonly CatalogEntry[] = [
  gmail,
  googleCalendar,
  googleDrive,
  notion,
  slack,
  kakaotalk,
  linear,
  atlassian,
  asana,
  todoist,
  airtable,
  github,
  vercel,
  cloudflare,
  supabase,
  sentry,
  figma,
  canva,
  stripe,
];
