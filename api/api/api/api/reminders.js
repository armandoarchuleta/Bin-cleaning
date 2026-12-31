const { db, denverToday, cfg } = require('../lib/util');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

module.exports = async (req, res) => {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).end();
  const supa = db();
  const tomorrow = denverToday(1);
  const { data: list } = await supa.from('customers').select('*')
    .eq('status', 'active').eq('next_service_date', tomorrow);
  let sent = 0;
  for (const c of list || []) {
    if (c.last_reminded === tomorrow) continue;
    const day = DAYS[new Date(tomorrow + 'T12:00:00Z').getUTCDay()];
    const msg = `${cfg.business.name}: reminder - your bin cleaning is tomorrow (${day}). Please leave your ${c.bins} bin${c.bins > 1 ? 's' : ''} at the curb/accessible. Questions? ${cfg.business.phone}`;
    try {
      if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
        await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: 'Basic ' + Buffer.from(process.env.TWILIO_ACCOUNT_SID + ':' + process.env.TWILIO_AUTH_TOKEN).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ To: '+1' + c.phone, From: process.env.TWILIO_FROM, Body: msg })
        });
      }
      if (process.env.RESEND_API_KEY) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: process.env.RESEND_FROM, to: c.email, subject: 'Bin cleaning tomorrow', text: msg })
        });
      }
      await supa.from('customers').update({ last_reminded: tomorrow }).eq('id', c.id);
      sent++;
    } catch (e) { console.error('reminder failed', c.id, e); }
  }
  res.json({ date: tomorrow, due: (list || []).length, sent });
};
