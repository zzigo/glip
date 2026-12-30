import test from 'node:test';
import assert from 'node:assert/strict';
import {roleFor, podsFor, safeReturn, parseCookies, cookie, isPrivatePod} from '../src/access.ts';

test('the sysop is exactly the configured subject; stored roles cannot claim it', () => {
  assert.equal(roleFor('abc', 'user', 'abc'), 'sysop');
  assert.equal(roleFor('xyz', 'sysop', 'abc'), 'user');
  assert.equal(roleFor('xyz', 'admin', 'abc'), 'admin');
});

test('private pods: all for the sysop, unexpired grants for others', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  assert.deepEqual(podsFor('sysop', [], now), ['sco', 'edu-untref']);
  assert.deepEqual(podsFor('user', [{pod: 'sco', expiresAt: null}], now), ['sco']);
  assert.deepEqual(podsFor('user', [{pod: 'sco', expiresAt: new Date('2026-12-19T00:00:00Z')}], now), []);
  assert.equal(isPrivatePod('sco'), true);
  assert.equal(isPrivatePod('help'), false);
});

test('return paths stay on this site and default to /status', () => {
  assert.equal(safeReturn('/status#modelos'), '/status#modelos');
  assert.equal(safeReturn(null), '/status');
  for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', '']) assert.equal(safeReturn(bad), '/status');
});

test('cookies: httpOnly, Lax, Secure in production', () => {
  assert.deepEqual(parseCookies('a=1; glip_session=x%2By; b'), {a: '1', glip_session: 'x+y'});
  assert.equal(cookie('s', 'v', {maxAge: 60}), 's=v; Path=/; Max-Age=60; HttpOnly; SameSite=Lax; Secure');
  assert.doesNotMatch(cookie('s', 'v', {maxAge: 0, secure: false}), /Secure/);
});
