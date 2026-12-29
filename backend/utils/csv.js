// Quotes every cell. A leading = + - @ is prefixed so spreadsheets do not run it as a formula.
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
module.exports = (rows) => rows.map((r) => r.map(cell).join(',')).join('\r\n');
