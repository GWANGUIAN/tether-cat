import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  MAX_TEMPLATES,
  type Template,
} from '@tethercat/protocol';
import type { TemplateStore } from '../ports/store.js';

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
        createAppError(
          'INVALID_INPUT',
          tr(
            `자주 쓰는 지시는 ${String(MAX_TEMPLATES)}개까지 저장할 수 있습니다.`,
            `You can save up to ${String(MAX_TEMPLATES)} requests.`,
          ),
        ),
      );
    }
    this.#templates.save(template);
  }

  delete(id: string): void {
    this.#templates.delete(id);
  }
}
