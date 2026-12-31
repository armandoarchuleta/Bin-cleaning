const { db, readJson, nextWeekday, addMonths, denverToday, cfg } = require('../lib/util');

module.exports = async (req, res) => {
  if (req.headers['x-hub-password'] !== process.env.HUB_PASSWORD || !process.env.HUB_PASSWORD) return res.status(401).json({ error: 'Unauthorized' });
  const supa = db();

  if (req.method === 'GET') {
    const [c, p, e] = await Promise.all([
      supa.from('customers').select('id,created_at,name,phone,email,address,zip,bins,plan,pickup_day,price_cents,status,next_service_date,agreed_at,notes').order('created_at', { ascending: false }),
      supa.from('payments').select('*').order('created_at', { ascending: false }),
      supa.from('expenses').select('*').order('spent_on', { ascending: false })
    ]);
    return res.json({ customers: c.data || [], payments: p.data || [], expenses: e.data || [], today: denverToday(), zips: cfg.zips });
  }

  const b = readJson(req);
  const cents = Math.round(parseFloat(b.amount || 0) * 100);

  if (b.action === 'expense') {
    await supa.from('expenses').insert({ spent_on: b.date || denverToday(), category: b.category || null, amount_cents: cents, note: b.note || null });
  } else if (b.action === 'delete_expense') {
    await supa.from('expenses').delete().eq('id', b.id);
  } else if (b.action === 'entry') { // manual charge (owes) or payment (cash/check)
    await supa.from('payments').insert({ customer_id: b.customer_id, kind: b.kind === 'payment' ? 'payment' : 'charge', amount_cents: cents, note: b.note || 'Manual entry' });
  } else if (b.action === 'done') { // mark cleaning done -> advance next date
    const { data: c } = await supa.from('customers').select('*').eq('id', b.customer_id).single();
    const p = cfg.plans[c.plan];
    if (p.months) {
      const next = nextWeekday(addMonths(c.next_service_date || denverToday(), p.months), c.pickup_day);
      await supa.from('customers').update({ next_service_date: next }).eq('id', c.id);
    } else {
      await supa.from('customers').update({ next_service_date: null, status: 'completed' }).eq('id', c.id);
    }
  } else if (b.action === 'update') {
    const allowed = ['next_service_date', 'notes', 'status', 'pickup_day'];
    const patch = {}; allowed.forEach(k => { if (k in b.patch) patch[k] = b.patch[k]; });
    await supa.from('customers').update(patch).eq('id', b.customer_id);
  } else return res.status(400).json({ error: 'bad action' });
  res.json({ ok: true });
};
