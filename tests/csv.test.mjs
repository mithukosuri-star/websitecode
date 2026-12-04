import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvCell } from '../src/lib/csv.ts';

test('quotes delimiters and embedded quotes', () => {
  assert.equal(csvCell('hello, "world"'), '"hello, ""world"""');
});
test('neutralizes spreadsheet formula prefixes even after whitespace', () => {
  for (const value of ['=1+1', '+SUM(A1)', '-1+1', '@SUM(A1)', '  =1+1', '\tfoo', '\r=1', '\ufeff=1+1', '\u200b=cmd', '\u00a0+1']) {
    assert.equal(csvCell(value), `"'${value}"`);
  }
});
test('handles empty and numeric cells', () => {
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(42), '"42"');
});
