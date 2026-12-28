import { expect, it } from 'vitest';
import { normalizeRelayUrl } from './relay-url.js';

it.each([
  ['wss://relay.example.com', 'wss://relay.example.com'],
  [' wss://relay.example.com/path?x=1 ', 'wss://relay.example.com'],
  ['ws://127.0.0.1:8787', 'ws://127.0.0.1:8787'],
  ['ws://relay.example.com', undefined],
  ['https://relay.example.com', undefined],
  ['relay', undefined],
])('%s → %s', (input, expected) => {
  expect(normalizeRelayUrl(input)).toBe(expected);
});
