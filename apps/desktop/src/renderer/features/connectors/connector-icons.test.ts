import { catalog } from '@tethercat/connectors';
import { hasConnectorIcon } from '@tethercat/ui';
import { expect, it } from 'vitest';

it('목록의 모든 서비스에 공식 아이콘이 있다', () => {
  expect(catalog.filter(({ id }) => !hasConnectorIcon(id)).map(({ id }) => id)).toEqual([]);
});
