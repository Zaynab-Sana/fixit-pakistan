const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
module.exports = { norm, escapeRegex };
