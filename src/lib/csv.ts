/** Quote a CSV cell and prevent spreadsheet applications treating untrusted text as a formula. */
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  // Include whitespace and control characters that spreadsheets may ignore before a formula.
  // Control characters before a formula must be treated as unsafe too.
  // eslint-disable-next-line no-control-regex
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
