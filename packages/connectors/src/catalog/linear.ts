import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read, change, send } = rulesFor('Linear');

export const linear: CatalogEntry = {
  id: 'linear',
  name: 'Linear',
  category: t('linear.work'),
  description: t('linear.finds-creates-and-edits-issues'),
  methods: directOrClaude('https://mcp.linear.app/mcp', {
    returnsToApp: true,
    directory: 'linear',
    scopes: ['read', 'write'],
  }),
  abilities: {
    read: [t('linear.find-and-read-issues-projects'), t('linear.view-teams-and-members')],
    ask: [t('linear.create-and-edit-issues-projects'), t('linear.write-comments')],
  },
  tools: {
    ...read(
      t('linear.looking-at-issues'),
      'list_issues',
      'get_issue',
      'list_issue_labels',
      'list_comments',
    ),
    ...read(t('linear.looking-at-projects'), 'list_projects', 'get_project', 'list_cycles'),
    ...read(t('linear.looking-at-documents'), 'list_documents', 'get_document'),
    ...read(t('linear.looking-at-teams'), 'list_teams', 'get_team', 'list_users', 'get_user'),
    ...read(t('linear.looking-at-customer-requests'), 'list_customer_needs'),
    ...change(t('linear.create-issue'), 'create_issue'),
    ...change(t('linear.edit-issue'), 'update_issue'),
    ...change(t('linear.create-or-edit-issue'), 'save_issue'),
    ...change(
      t('linear.create-or-edit-project'),
      'create_project',
      'update_project',
      'save_project',
    ),
    ...change(
      t('linear.create-or-edit-document'),
      'create_document',
      'update_document',
      'save_document',
    ),
    ...change(t('linear.save-customer-request'), 'save_customer_need'),
    ...send(t('linear.write-comment'), 'create_comment', 'save_comment'),
  },
  fields: {
    title: t('linear.title'),
    description: t('linear.description'),
    body: t('linear.content'),
    team: t('linear.team'),
    assignee: t('linear.assignee'),
  },
  bodyFields: ['description', 'body'],
  help: directHelp('Linear'),
  source: { url: 'https://linear.app/docs/mcp', checkedAt: '2026-12-29' },
};
