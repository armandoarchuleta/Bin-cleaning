let C, plan = 'monthly';
const $ = s => document.querySelector(s), f = $('#f');
const money = c => '$' + (c / 100).toFixed(c % 100 ? 2 : 0);
const price = () => { const p = C.plans[plan], b = +f.bins.value || 1; return p.base + Math.max(0, b - C.includedBins) * p.extra; };

function drawPlans() {
  $('#plans').innerHTML = Object.entries(C.plans).map(([k, p]) =>
    `<div class="plan ${k === plan ? 'sel' : ''}" data-k="${k}"><h3>${p.label}</h3><div class="p">${money(p.base)}</div><small>${p.tagline}<br>first ${C.includedBins} bins</small></div>`).join('');
  document.querySelectorAll('.plan').forEach(e => e.onclick = () => { plan = e.dataset.k; drawPlans(); line(); });
}
function line() {
  const p = C.plans[plan];
  $('#priceline').innerHTML = `<b>${p.label}: ${money(price())}</b>${p.mode === 'subscription' ? ' per ' + (p.count === 1 ? 'month' : p.count + ' months') : ' once'} for ${f.bins.value || 1} bin(s) &middot; +${money(p.extra)} per bin over ${C.includedBins}`;
}
function agreement() {
  return `<p><b>${C.business.name} - Bin Cleaning Service Agreement</b> (v${C.agreementVersion})</p>
<p>1. <b>Service.</b> Provider will clean and sanitize the customer's curbside trash/recycling bins at the service address on the customer's selected weekday (Mon-Fri), on the schedule of the plan chosen (one-time, quarterly or monthly).</p>
<p>2. <b>Access.</b> Customer will leave bins accessible (e.g., at the curb or an unlocked gate) and empty. Provider is not responsible for bins not made accessible; that visit may still be charged.</p>
<p>3. <b>Payment.</b> Customer authorizes recurring charges to the card provided via Stripe at the plan price shown, plus any per-bin add-ons. Recurring plans renew automatically until cancelled or paused.</p>
<p>4. <b>Cancel / pause.</b> Customer may update their card, pause or cancel at any time through the customer billing portal; changes apply to future billing periods. Completed cleanings are non-refundable.</p>
<p>5. <b>Weather &amp; rescheduling.</b> Provider may reschedule for weather, freezing temperatures or safety; Provider will notify the customer.</p>
<p>6. <b>Liability.</b> Provider will use reasonable care. Provider is not liable for pre-existing damage or wear to bins. Water use is limited to the bin-washing process.</p>
<p>7. <b>Consent.</b> Customer consents to text and email reminders about service. Electronic signature has the same effect as a handwritten signature.</p>`;
}
(async () => {
  C = await (await fetch('/api/config')).json();
  $('#zones').textContent = 'Serving ' + Object.values(C.zips).join(', ') + ', CO. Weekday service Mon-Fri.';
  $('#tel').textContent = C.business.phone; $('#tel').href = 'tel:' + C.business.phone.replace(/\D/g, '');
  const names = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  f.pickup_day.innerHTML = C.pickupDays.map(d => `<option value="${d}">${names[d]}</option>`).join('');
  $('#agree').innerHTML = agreement();
  const q = new URLSearchParams(location.search);
  if (C.plans[q.get('plan')]) plan = q.get('plan');
  if (q.get('canceled')) $('#msg').innerHTML = '<div class="msg err">Checkout was canceled. You can try again below.</div>';
  drawPlans(); line();
  f.bins.oninput = line;
  f.zip.oninput = () => {
    const z = f.zip.value.trim();
    $('#zipmsg').innerHTML = z.length < 5 ? '' : C.zips[z] ? `<div class="msg ok">Great - we service ${C.zips[z]} (${z}).</div>` : `<div class="msg err">Sorry, ${z} is outside our service area.</div>`;
  };
})();

// signature pad
const cv = $('#sig'), ctx = cv.getContext('2d'); let drawing = false, signed = false;
function size() { const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; ctx.scale(d, d); ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.strokeStyle = '#000'; }
size();
const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.onpointerdown = e => { drawing = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pt(e)); };
cv.onpointermove = e => { if (!drawing) return; ctx.lineTo(...pt(e)); ctx.stroke(); signed = true; };
cv.onpointerup = () => drawing = false;
$('#clr').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); signed = false; };

f.onsubmit = async e => {
  e.preventDefault();
  const m = $('#msg'); m.innerHTML = '';
  if (!C.zips[f.zip.value.trim()]) return m.innerHTML = '<div class="msg err">That ZIP code is outside our service area.</div>';
  if (!$('#agreeck').checked || !signed) return m.innerHTML = '<div class="msg err">Please check the agreement box and sign.</div>';
  $('#go').disabled = true; $('#go').textContent = 'One moment...';
  const body = Object.fromEntries(new FormData(f)); body.plan = plan; body.agree = true; body.signature = cv.toDataURL('image/png');
  const r = await fetch('/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (j.url) location.href = j.url;
  else { m.innerHTML = `<div class="msg err">${j.error}</div>`; $('#go').disabled = false; $('#go').textContent = 'Continue to secure payment'; scrollTo(0, 0); }
};
