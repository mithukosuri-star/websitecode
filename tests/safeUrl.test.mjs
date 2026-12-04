import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeDomToken, safeExternalUrl, safeImageUrl, safeMailto } from '../src/lib/safeUrl.ts';

test('safeExternalUrl accepts valid https URLs and normalizes bare domains when allowed', () => {
  assert.equal(safeExternalUrl('https://github.com/org/repo'), 'https://github.com/org/repo');
  assert.equal(safeExternalUrl('github.com/org', { allowBareDomain: true }), 'https://github.com/org');
  assert.equal(safeExternalUrl('https://github.com/org'), 'https://github.com/org');
});

test('safeExternalUrl rejects script, data, credential and obfuscated URLs', () => {
  const blocked = [
    'javascript:alert(1)',
    '  JaVaScRiPt:alert(1)',
    'java\u0000script:alert(1)',
    'java\u200bscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    '//evil.example/path',
    '\\\\evil.example\\path',
    'https://user:pass@example.com/',
    'http://insecure.example/',
    'not a url',
  ];
  for (const value of blocked) {
    assert.equal(safeExternalUrl(value, { allowBareDomain: true }), null, value);
  }
});

test('safeImageUrl permits same-origin paths and https images only', () => {
  assert.equal(safeImageUrl('/team/akash-kumar.webp'), '/team/akash-kumar.webp');
  assert.equal(safeImageUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
  for (const value of ['//evil.example/a.png', '/\\evil.example/a.png', 'data:image/svg+xml,<svg/>', 'javascript:alert(1)']) {
    assert.equal(safeImageUrl(value), null, value);
  }
});

test('safeMailto blocks CRLF header injection and invalid addresses', () => {
  assert.equal(safeMailto('member@bbit.ac.in'), 'mailto:member@bbit.ac.in');
  assert.equal(safeMailto('a@b.co\r\nBcc: attacker@evil.test'), null);
  assert.equal(safeMailto('a@b.co?subject=x'), null);
});

test('safeDomToken prevents SVG url(#...) breakout', () => {
  assert.equal(safeDomToken('akash', 'fallback'), 'akash');
  assert.equal(safeDomToken('div-tech_01', 'fallback'), 'div-tech_01');
  assert.equal(safeDomToken('x) url(https://evil.test', 'fallback'), 'fallback');
});
