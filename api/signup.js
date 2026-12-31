const Stripe = require('stripe');
const { db, priceCents, denverToday, nextWeekday, readJson, digits, cfg } = require('../lib/util');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const b = readJson(req);
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const phone = digits(b.phone);
    const address = String(b.address || '').trim();
    const zip = String(b.zip || '').trim().slice(0, 5);
    const bins = parseInt(b.bins, 10);
    const day = parseInt(b.pickup_day, 10);
    const plan = b.plan;

    if (!name || !address || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Please fill in name, email and address.' });
    if (phone.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit phone number.' });
    if (!cfg.zips[zip]) return res.status(400).json({ error: `Sorry, ${zip} is outside our service area (${Object.entries(cfg.zips).map(([z, t]) => `${t} ${z}`).join(', ')}).` });
    if (!(bins >= 1 && bins <= 20)) return res.status(400).json({ error: 'Number of bins must be 1-20.' });
    if (!cfg.pickupDays.includes(day)) return res.status(400).json({ error: 'Pickup day must be Monday-Friday.' });
    if (!cfg.plans[plan]) return res.status(400).json({ error: 'Choose a plan.' });
    if (!b.agree || !b.signature || !String(b.signature).startsWith('data:image/png')) return res.status(400).json({ error: 'Please accept and sign the service agreement.' });

    const price = priceCents(plan, bins);
    const first = nextWeekday(denverToday(3), day); // at least 3 days out

    const supa = db();
    const { data: cust, error } = await supa.from('customers').insert({
      name, email, phone, address, zip, bins, plan, pickup_day: day, price_cents: price,
      status: 'pending', next_service_date: first, signature: b.signature,
      agreed_at: new Date().toISOString(), agreement_version: cfg.agreementVersion
    }).select().single();
    if (error) throw error;

    if (!process.env.STRIPE_SECRET_KEY) {
      return res.json({ url: `${process.env.SITE_URL || ''}/success.html?pending=1` });
    }
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const p = cfg.plans[plan];
    const line = {
      quantity: 1,
      price_data: {
        currency: 'usd', unit_amount: price,
        product_data: { name: `${p.label} Bin Cleaning (${bins} bin${bins > 1 ? 's' : ''})` },
        ...(p.mode === 'subscription' ? { recurring: { interval: p.interval, interval_count: p.count } } : {})
      }
    };
    const session = await stripe.checkout.sessions.create({
      mode: p.mode,
      line_items: [line],
      customer_email: email,
      ...(p.mode === 'payment' ? { customer_creation: 'always' } : {}),
      metadata: { customer_id: cust.id },
      ...(p.mode === 'subscription' ? { subscription_data: { metadata: { customer_id: cust.id } } } : {}),
      success_url: `${process.env.SITE_URL}/success.html`,
      cancel_url: `${process.env.SITE_URL}/?canceled=1`
    });
    res.json({ url: session.url });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Something went wrong. Please call ' + cfg.business.phone });
  }
};
