import {
  AppErrorException,
  createAppError,
  MAX_TEMPLATES,
  type Template,
} from '@tethercat/protocol';
import type { TemplateStore } from '../ports/store.js';
import { t } from '../messages/index.js';

/** 자주 쓰는 지시를 보관합니다. */
export class TemplateService {
  readonly #templates: TemplateStore;

  constructor(templates: TemplateStore) {
    this.#templates = templates;
  }

  list(): Template[] {
    return this.#templates.list();
  }

  save(template: Template): void {
    const others = this.#templates.list().filter(({ id }) => id !== template.id);
    if (others.length >= MAX_TEMPLATES) {
      throw new AppErrorException(
        createAppError('INVALID_INPUT', t('automation.you-can-save-up', { max: MAX_TEMPLATES })),
      );
    }
    this.#templates.save(template);
  }

  delete(id: string): void {
    this.#templates.delete(id);
  }
}
