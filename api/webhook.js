const Stripe = require('stripe');
const { db } = require('../lib/util');

module.exports.config = { api: { bodyParser: false } };

function raw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

module.exports = async (req, res) => {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let evt;
  try {
    evt = stripe.webhooks.constructEvent(await raw(req), req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (e) { return res.status(400).send('Bad signature'); }

  const supa = db();
  const ledger = async (customer_id, cents, ref, note) => {
    if (!customer_id) return;
    await supa.from('payments').upsert([
      { customer_id, kind: 'charge', amount_cents: cents, note, stripe_ref: ref + ':c' },
      { customer_id, kind: 'payment', amount_cents: cents, note, stripe_ref: ref + ':p' }
    ], { onConflict: 'stripe_ref', ignoreDuplicates: true });
  };

  try {
    const o = evt.data.object;
    if (evt.type === 'checkout.session.completed') {
      const id = o.metadata && o.metadata.customer_id;
      await supa.from('customers').update({
        status: 'active', stripe_customer_id: o.customer, stripe_subscription_id: o.subscription || null
      }).eq('id', id);
      if (o.mode === 'payment' && o.payment_status === 'paid') await ledger(id, o.amount_total, o.payment_intent, 'One-time cleaning (Stripe)');
    } else if (evt.type === 'invoice.paid') {
      const { data: c } = await supa.from('customers').select('id').eq('stripe_customer_id', o.customer).maybeSingle();
      if (c) await ledger(c.id, o.amount_paid, o.id, 'Subscription payment (Stripe)');
    } else if (evt.type === 'customer.subscription.updated') {
      let status = 'active';
      if (o.pause_collection) status = 'paused';
      else if (['canceled', 'unpaid', 'incomplete_expired'].includes(o.status)) status = 'canceled';
      await supa.from('customers').update({ status }).eq('stripe_subscription_id', o.id);
    } else if (evt.type === 'customer.subscription.deleted') {
      await supa.from('customers').update({ status: 'canceled' }).eq('stripe_subscription_id', o.id);
    }
  } catch (e) { console.error(e); return res.status(500).send('error'); }
  res.json({ received: true });
};
