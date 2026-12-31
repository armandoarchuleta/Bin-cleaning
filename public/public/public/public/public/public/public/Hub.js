const $ = s => document.querySelector(s);
const money = c => '$' + ((c || 0) / 100).toFixed(2);
const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const PLAN = { one_time: 'One-Time', quarterly: 'Quarterly', monthly: 'Monthly' };
let D, view = 'customers', PW = localStorage.hubpw || '';

const api = async (body) => {
  const r = await fetch('/api/hub', {
    method: body ? 'POST' : 'GET',
    headers: { 'x-hub-password': PW, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  if (r.status === 401) throw new Error('Wrong password');
  return r.json();
};

async function load() {
  D = await api();D = JSON.parse(JSON.stringify(await api()), (k, v) => typeof v === 'string' ? v.replace(/[<>"]/g, '') : v);
  $('#login').style.display = 'none'; $('#app').style.display = 'block';
  render();
}
$('#lg').onclick = async () => {
  PW = $('#pw').value; localStorage.hubpw = PW;
  try { await load(); } catch (e) { $('#lm').innerHTML = '<div class="msg err">' + e.message + '</div>'; }
};
if (PW) load().catch(() => {});

document.querySelectorAll('.tile').forEach(t => t.onclick = () => {
  document.querySelectorAll('.tile').forEach(x => x.classList.remove('on'));
  t.classList.add('on'); view = t.dataset.v; render();
});

function bal(id) {
  let o = 0, p = 0;
  D.payments.filter(x => !id || x.customer_id === id).forEach(x => x.kind === 'charge' ? o += x.amount_cents : p += x.amount_cents);
  return { o, p, r: o - p };
}
function addDays(s, n) { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const pill = s => `<span class="pill ${s}">${s}</span>`;
const nameOf = id => (D.customers.find(c => c.id === id) || {}).name || '-';

function render() {
  const t = bal(); $('#sO').textContent = money(t.o); $('#sP').textContent = money(t.p); $('#sR').textContent = money(t.r);
  const end = addDays(D.today, 6);
  const due = D.customers.filter(c => ['active', 'pending'].includes(c.status) && c.next_service_date && c.next_service_date <= end)
    .sort((a, b) => a.next_service_date.localeCompare(b.next_service_date));
  $('#due').innerHTML = due.length ? `<table><tr><th>Date</th><th>Name</th><th>Address</th><th>Bins</th><th></th></tr>` +
    due.map(c => `<tr><td>${c.next_service_date}${c.next_service_date < D.today ? ' <b style="color:#ff5a4a">late</b>' : ''}</td><td>${c.name}</td><td>${c.address}</td><td>${c.bins}</td><td><button class="small" onclick="done('${c.id}')">Mark done</button></td></tr>`).join('') + '</table>'
    : '<p>Nobody due this week.</p>';
  ({ customers, schedule, payments, expenses, share })[view]();
}

function customers() {
  $('#view').innerHTML = `<h2>Customers (${D.customers.length})</h2><div class="scroll"><table>
<tr><th>Name</th><th>Contact</th><th>Address</th><th>Plan</th><th>Status</th><th>Next</th><th>Remaining</th></tr>` +
    D.customers.map(c => `<tr><td>${c.name}</td><td><a href="tel:${c.phone}">${c.phone}</a><br><a href="mailto:${c.email}">${c.email}</a></td>
<td>${c.address} ${c.zip}</td><td>${PLAN[c.plan]}<br>${c.bins} bins, ${DAYS[c.pickup_day]}<br>${money(c.price_cents)}</td>
<td>${pill(c.status)}<br><select onchange="upd('${c.id}',{status:this.value})">${['pending', 'active', 'paused', 'canceled', 'completed'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
<td><input type="date" value="${c.next_service_date || ''}" onchange="upd('${c.id}',{next_service_date:this.value||null})"></td>
<td>${money(bal(c.id).r)}</td></tr>`).join('') + '</table></div>';
}

function schedule() {
  const list = D.customers.filter(c => ['active', 'pending'].includes(c.status) && c.next_service_date);
  let h = '<h2>Schedule / Routes (next 2 weeks)</h2>';
  for (let i = 0; i < 14; i++) {
    const d = addDays(D.today, i), day = list.filter(c => c.next_service_date === d);
    if (!day.length) continue;
    const route = 'https://www.google.com/maps/dir/' + day.map(c => encodeURIComponent(c.address + ' ' + c.zip)).join('/');
    h += `<h3>${new Date(d + 'T12:00:00Z').toDateString()} (${day.length}) <a class="btn" style="padding:4px 10px;font-size:.8rem" target="_blank" href="${route}">Open route</a></h3><ul>` +
      day.map(c => `<li>${c.name} - ${c.address} (${c.bins} bins) <button class="small" onclick="done('${c.id}')">Done</button></li>`).join('') + '</ul>';
  }
  $('#view').innerHTML = h === '<h2>Schedule / Routes (next 2 weeks)</h2>' ? h + '<p>No cleanings scheduled.</p>' : h;
}

function payments() {
  $('#view').innerHTML = `<h2>Payments</h2>
<p>Add cash/check payments or charges (what a customer owes).</p>
<div class="row"><div><label>Customer</label><select id="pc">${D.customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
<div><label>Type</label><select id="pk"><option value="payment">Payment received</option><option value="charge">Charge (owes)</option></select></div></div>
<div class="row"><div><label>Amount $</label><input id="pa" type="number" step="0.01"></div><div><label>Note</label><input id="pn"></div></div><br>
<button onclick="entry()">Add</button>
<div class="scroll"><table><tr><th>Date</th><th>Customer</th><th>Type</th><th>Amount</th><th>Note</th></tr>` +
    D.payments.map(p => `<tr><td>${p.created_at.slice(0, 10)}</td><td>${nameOf(p.customer_id)}</td><td>${p.kind}</td><td>${money(p.amount_cents)}</td><td>${p.note || ''}</td></tr>`).join('') + '</table></div>';
}

function expenses() {
  const tot = D.expenses.reduce((a, e) => a + e.amount_cents, 0);
  $('#view').innerHTML = `<h2>Expenses (total ${money(tot)})</h2>
<div class="row"><div><label>Date</label><input id="ed" type="date" value="${D.today}"></div>
<div><label>Category</label><select id="ec"><option>Fuel</option><option>Supplies</option><option>Equipment</option><option>Water</option><option>Insurance</option><option>Marketing</option><option>Other</option></select></div></div>
<div class="row"><div><label>Amount $</label><input id="ea" type="number" step="0.01"></div><div><label>Note</label><input id="en"></div></div><br>
<button onclick="addExp()">Add expense</button>
<div class="scroll"><table><tr><th>Date</th><th>Category</th><th>Amount</th><th>Note</th><th></th></tr>` +
    D.expenses.map(e => `<tr><td>${e.spent_on}</td><td>${e.category || ''}</td><td>${money(e.amount_cents)}</td><td>${e.note || ''}</td><td><button class="small ghost" onclick="delExp('${e.id}')">Delete</button></td></tr>`).join('') + '</table></div>';
}

function share() {
  const base = location.origin + '/';
  const qr = u => 'https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=' + encodeURIComponent(u);
  const links = [['Signup page', base], ['One-Time', base + '?plan=one_time'], ['Quarterly', base + '?plan=quarterly'], ['Monthly', base + '?plan=monthly']];
  $('#view').innerHTML = '<h2>Share / QR codes</h2><p>Press and hold a QR code to save it.</p><div class="tiles">' +
    links.map(([n, u]) => `<div class="card" style="text-align:center"><h3>${n}</h3><img src="${qr(u)}" style="width:100%;max-width:220px;background:#fff;padding:8px;border-radius:8px"><br><input value="${u}" readonly onclick="this.select()"></div>`).join('') + '</div>';
}

async function act(b) { try { await api(b); await load(); } catch (e) { alert(e.message); } }
const done = id => confirm('Mark this cleaning done?') && act({ action: 'done', customer_id: id });
const upd = (id, patch) => act({ action: 'update', customer_id: id, patch });
const entry = () => act({ action: 'entry', customer_id: $('#pc').value, kind: $('#pk').value, amount: $('#pa').value, note: $('#pn').value });
const addExp = () => act({ action: 'expense', date: $('#ed').value, category: $('#ec').value, amount: $('#ea').value, note: $('#en').value });
const delExp = id => confirm('Delete this expense?') && act({ action: 'delete_expense', id });
