/** Quote a CSV cell and prevent spreadsheet applications treating untrusted text as a formula. */
export function csvCell(value: unknown): string {
  const text = String(value ?? '');
  // Spreadsheets may skip whitespace, control chars, BOM and zero-width marks
  // before evaluating =, +, - or @ as a formula (CSV/Excel formula injection).
  // eslint-disable-next-line no-control-regex
  const unsafePrefix = /^[\s\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]*[=+\-@]|^[\t\r\n\ufeff]/;
  const safe = unsafePrefix.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
