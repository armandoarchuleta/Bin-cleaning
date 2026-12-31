// EDIT PRICES / ZIPS / DAYS HERE (amounts in cents)
module.exports = {
  business: { name: 'Western Slope Solutions LLC', phone: '970-629-1883' },
  zips: { '81650': 'Rifle', '81635': 'Parachute', '81652': 'Silt', '81647': 'New Castle' },
  pickupDays: [1, 2, 3, 4, 5], // Mon-Fri
  includedBins: 2,
  plans: {
    one_time:  { label: 'One-Time',  tagline: 'One cleaning, billed once',      base: 7000, extra: 1000, mode: 'payment' },
    quarterly: { label: 'Quarterly', tagline: 'Every 3 months, billed quarterly', base: 5000, extra: 1000, mode: 'subscription', interval: 'month', count: 3, months: 3 },
    monthly:   { label: 'Monthly',   tagline: 'Every month, billed monthly',    base: 3300, extra: 1000, mode: 'subscription', interval: 'month', count: 1, months: 1 }
  },
  agreementVersion: '2026-12-v1'
};
