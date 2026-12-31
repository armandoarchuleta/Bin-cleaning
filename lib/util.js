const { createClient } = require('@supabase/supabase-js');
const cfg = require('./config');

const db = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

function priceCents(plan, bins) {
  const p = cfg.plans[plan];
  if (!p) return null;
  return p.base + Math.max(0, bins - cfg.includedBins) * p.extra;
}

// today's date in Denver as YYYY-MM-DD
function denverToday(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(d);
}

function toDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
function fmt(d) { return d.toISOString().slice(0, 10); }

// first date on/after `fromStr` that falls on weekday dow (1=Mon..5=Fri)
function nextWeekday(fromStr, dow) {
  const d = toDate(fromStr);
  while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1);
  return fmt(d);
}
function addMonths(str, n) { const d = toDate(str); d.setUTCMonth(d.getUTCMonth() + n); return fmt(d); }

function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}
const digits = (s) => String(s || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');

module.exports = { db, priceCents, denverToday, nextWeekday, addMonths, readJson, digits, cfg };
