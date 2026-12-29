// Pakistan is UTC+5 all year (no daylight saving), so bookings use local Pakistan dates.
const pk = (ms = Date.now()) => new Date(ms + 5 * 3600000).toISOString();
const today = () => pk().slice(0, 10);
const nowTime = () => pk().slice(11, 16);
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;
module.exports = { today, nowTime, addDays, weekday, isDate };
