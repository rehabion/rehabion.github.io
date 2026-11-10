/* API tests for Danisa's phone line (Part B) and staff bookings — same set-up as clinic.test.mjs.
   A tiny fake Dograh server on :8799 records the outbound calls the worker asks for. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const PIN = process.env.PIN || '1234';
const KEY = process.env.PHONE_KEY || 'test-phone-key';
const ip = `10.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}`;
async function post(path, body, headers = {}) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...headers }, body: JSON.stringify(body) });
  return { status: r.status, d: await r.json().catch(() => ({})) };
}
const slug = 'ph-' + Date.now().toString(36);
let token;
const staff = (action, b = {}) => post('/clinic/staff', { c: slug, action, ...b }, { 'X-Clinic-Token': token });
const phone = (route, body, key = KEY) => post(`${route}${route.includes('?') ? '&' : '?'}c=${slug}`, body, { 'X-Phone-Key': key });

const calls = [];
const dograh = http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c);
  req.on('end', () => { calls.push({ url: req.url, key: req.headers['x-api-key'], body: JSON.parse(b || '{}') }); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ status: 'queued', workflow_run_id: calls.length, workflow_run_name: 'run' })); });
});
test.before(() => new Promise(r => dograh.listen(8799, '127.0.0.1', r)));
test.after(() => dograh.close());

test('set up a clinic', async () => {
  const c = await post('/clinic/create', { pin: PIN, c: slug, name: 'Phone Clinic' });
  assert.equal(c.status, 200, JSON.stringify(c.d));
  token = (await post('/clinic/login', { c: slug, pin: c.d.pin })).d.token;
  await staff('config', { cfg: { therapists: [{ name: 'Dr. A' }], hours: Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map(d => [d, [8, 20]])), break: null } });
});

test('phone endpoints need the shared key', async () => {
  assert.equal((await phone('/phone/context', {}, 'wrong')).status, 403);
  assert.equal((await phone('/phone/context', {}, '')).status, 403);
  assert.equal((await post('/phone/tool?c=' + slug + '&name=find_slots', {})).status, 403);
});

test('pre-call fetch gives Danisa the clinic, the time and the caller', async () => {
  const r = await phone('/phone/context', { event: 'call_inbound', call_inbound: { agent_id: 1, workflow_run_id: 9, from_number: '+923001234567', to_number: '+925112345' } });
  assert.equal(r.status, 200);
  const c = r.d.initial_context;
  assert.equal(c.clinic, slug);
  assert.match(c.greeting, /Phone Clinic/);
  assert.match(c.danisa_prompt, /PHONE call/);
  assert.match(c.danisa_prompt, /\+923001234567/);
});

let code;
test('a phone caller books, looks up and confirms with their own number', async () => {
  const s = await phone('/phone/tool?name=find_slots', { workflow_run_id: 9 });
  assert.ok(s.d.slots.length, JSON.stringify(s.d));
  const b = await phone('/phone/tool?name=book_appointment', { slot_id: s.d.slots[0].slot_id, name: 'Asma Khan', complaint: 'knee pain for two weeks', caller_number: '03001234567', red_flags_checked: true });
  assert.equal(b.d.booked, true, JSON.stringify(b.d));
  assert.ok(b.d.start > Date.now());
  code = b.d.code;
  assert.equal((await phone('/phone/tool?name=my_bookings', { phone: '0300-1234567', name: 'someone else' })).d.found, false);
  const m = await phone('/phone/tool?name=my_bookings', { phone: '0300-1234567', name: 'asma' });
  assert.equal(m.d.found, true); assert.equal(m.d.bookings[0].code, code);
  assert.equal((await phone('/phone/tool?name=confirm_appointment', { code, answer: 'confirmed' })).d.confirmed, true);
  const s2 = await phone('/phone/tool?name=find_slots', {});
  const free = s2.d.slots.find(x => x.slot_id !== s.d.slots[0].slot_id);
  assert.equal((await phone('/phone/tool?name=move_appointment', { code, phone: '0300 0000000', slot_id: free.slot_id })).d.moved, false);
  const mv = await phone('/phone/tool?name=move_appointment', { code, caller_number: '+923001234567', slot_id: free.slot_id });
  assert.equal(mv.d.moved, true, JSON.stringify(mv.d)); assert.equal(mv.d.code, code);
  assert.equal((await phone('/phone/tool?name=my_bookings', { phone: '03001234567', name: 'Asma' })).d.bookings[0].when, mv.d.when);
  assert.equal((await phone('/phone/tool?name=nope', {})).status, 400);
});

test('the web receptionist cannot use phone-only tools', async () => {
  assert.equal((await post('/clinic/tool', { c: slug, name: 'confirm_appointment', args: { code, answer: 'cancel' } })).status, 400);
});

test('staff book a walk-in; red flags are refused', async () => {
  const f = await staff('find', {});
  assert.ok(f.d.slots.length);
  const ok = await staff('book', { slot_id: f.d.slots[1].slot_id, name: 'Walk In', phone: '03211234567', complaint: 'neck stiffness' });
  assert.equal(ok.d.booked, true, JSON.stringify(ok.d));
  const no = await staff('book', { slot_id: f.d.slots[2].slot_id, name: 'Red Flag', phone: '03331234567', complaint: 'back pain and lost bladder control since morning' });
  assert.equal(no.status, 400); assert.match(no.d.error, /Red-flag/);
});

test('staff ask Danisa to phone a patient → the worker calls Dograh', async () => {
  const g = await staff('get');
  assert.equal(g.d.phone, true);
  const b = g.d.bookings.find(x => x.name === 'Walk In');
  const r = await staff('phone', { kind: 'reminder', id: b.id });
  assert.equal(r.d.calling, true, JSON.stringify(r.d));
  const c = calls.at(-1);
  assert.equal(c.url, '/api/v1/public/agent/workflow/agent-test');
  assert.equal(c.key, 'test-dograh');
  assert.equal(c.body.phone_number, '+923211234567');
  assert.equal(c.body.initial_context.purpose, 'reminder');
  assert.equal(c.body.initial_context.booking_code, b.code);
  assert.match(c.body.initial_context.danisa_prompt, /reminder call/i);
});

test('after the call, Dograh\'s webhook is counted', async () => {
  assert.equal((await phone('/phone/done', { duration: 75, disposition: 'completed', caller: '+923001234567' })).status, 200);
  await new Promise(r => setTimeout(r, 1500));
  const s = Object.values((await staff('get')).d.stats).reduce((a, d) => a + (d.phone_call || 0), 0);
  assert.equal(s, 1);
});
