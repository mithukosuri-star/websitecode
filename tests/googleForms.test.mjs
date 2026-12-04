import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGoogleFormInput } from '../src/lib/googleForms.ts';

test('accepts and normalizes a published form and embed', () => {
  const result = parseGoogleFormInput('<iframe src="https://docs.google.com/forms/d/e/abcdefghijklmnop/viewform?entry.1=x&amp;usp=embed"></iframe>');
  assert.equal(result.valid, true);
  assert.equal(result.normalizedUrl, 'https://docs.google.com/forms/d/e/abcdefghijklmnop/viewform?entry.1=x');
  assert.match(result.embedUrl, /embedded=true/);
});
test('rejects non-Google and non-HTTPS form URLs', () => {
  for (const url of ['https://docs.google.com.evil.test/forms/d/e/abcdefghijklmnop/viewform', 'javascript:alert(1)', 'https://forms.gle/']) {
    assert.equal(parseGoogleFormInput(url).valid, false);
  }
});
test('short links open externally', () => {
  const result = parseGoogleFormInput('forms.gle/abcdef');
  assert.equal(result.isShortLink, true);
  assert.equal(result.embedUrl, null);
  assert.equal(result.externalUrl, 'https://forms.gle/abcdef');
});
