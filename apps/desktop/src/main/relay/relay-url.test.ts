import { expect, it } from 'vitest';
import { normalizeRelayUrl } from './relay-url.js';

it.each([
  ['wss://relay.example.com', 'wss://relay.example.com'],
  [' https://relay.example.com/ ', 'wss://relay.example.com'],
  ['relay.example.com', 'wss://relay.example.com'],
  ['ws://127.0.0.1:8787', 'ws://127.0.0.1:8787'],
  ['http://localhost:8787', 'ws://localhost:8787'],
  ['ws://relay.example.com', undefined],
  ['wss://user:pass@relay.example.com', undefined],
  ['wss://relay.example.com/path', undefined],
  ['file:///C:/x', undefined],
  ['', undefined],
])('%s → %s', (input, expected) => {
  expect(normalizeRelayUrl(input)).toBe(expected);
});
