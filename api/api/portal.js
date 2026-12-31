const Stripe = require('stripe');
const { db, readJson, digits } = require('../lib/util');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const b = readJson(req);
  const email = String(b.email || '').trim().toLowerCase();
  const phone = digits(b.phone);
  const { data } = await db().from('customers').select('stripe_customer_id')
    .eq('email', email).eq('phone', phone).not('stripe_customer_id', 'is', null)
    .order('created_at', { ascending: false }).limit(1);
  if (!data || !data.length) return res.status(404).json({ error: 'No account found with that email and phone.' });
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const s = await stripe.billingPortal.sessions.create({ customer: data[0].stripe_customer_id, return_url: process.env.SITE_URL + '/portal.html' });
  res.json({ url: s.url });
};
