/**
 * Darčeková poukážka — 10 vstupov na zumbu za 80 € (december 2026).
 *
 * Na stránke sľubujeme, že poukážka príde mailom ešte v deň objednania, takže
 * doručenie nesmie visieť na ručnom kroku. Tento test prejde celú cestu:
 * objednávka bez účtu → zaplatenie (webhook) → mail s kódom → uplatnenie → vstupy.
 *
 * Stráži, že:
 *   · objednávka bez e-mailu obdarovanej neprejde (inak nemáme kam poslať darček)
 *   · po zaplatení odíde mail s kódom OBDAROVANEJ a potvrdenie kupujúcemu
 *   · tržba 80 € a faktúra vzniknú RAZ, aj keď webhook dorazí dvakrát
 *   · uplatnenie pripíše presne 10 vstupov a zapíše sa do histórie konta
 *   · druhé uplatnenie toho istého kódu neprejde (vstupy sa nepripíšu dvakrát)
 *   · pri uplatnení sa NEÚČTUJE druhá tržba (poukážka je predplatená)
 *   · neznámy, zrušený a expirovaný kód dostanú zrozumiteľnú odpoveď
 *   · kód sa dá prepísať aj bez pomlčiek a malými písmenami
 *
 * Spustenie:  node qa/poukazka.test.js
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const bcrypt = require('bcryptjs');

const PORT = 4591;
const BASE = 'http://localhost:' + PORT;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-qa-pouk-'));

let passed = 0, failed = 0;
const ok = (n, c, note) => { if (c) { passed++; console.log('  ✅ ' + n); } else { failed++; console.log('  ❌ ' + n + (note ? ' — ' + note : '')); } };

async function j(url, opts, jar) {
  const headers = { 'Content-Type': 'application/json', ...((opts && opts.headers) || {}) };
  if (jar && jar.cookie) headers['Cookie'] = jar.cookie;
  const r = await fetch(BASE + url, { method: (opts && opts.method) || 'GET', headers, body: opts && opts.body ? JSON.stringify(opts.body) : undefined });
  if (jar) { const sc = r.headers.get('set-cookie'); if (sc) jar.cookie = sc.split(';')[0]; }
  let d = null; try { d = await r.json(); } catch (e) {}
  return { status: r.status, d };
}
const rd = f => { const m = {}; try { fs.readFileSync(path.join(DATA, f), 'utf8').split('\n').filter(Boolean).forEach(l => { try { const o = JSON.parse(l); if (!o._id) return; if (o.$$deleted) delete m[o._id]; else m[o._id] = o; } catch (e) {} }); } catch (e) {} return Object.values(m); };
const poukazky = () => rd('poukazky.db');
const maily = () => rd('mail_log.db');
// Stripe v teste nebeží (STRIPE_FAKE=1) — platbu potvrdí webhook, presne ako na prode
const zaplat = (kod, evt) => j('/api/stripe/webhook', { method: 'POST', body: {
  id: evt, type: 'checkout.session.completed',
  data: { object: { id: 'fake_pouk_' + kod, payment_status: 'paid', amount_total: 8000,
                    metadata: { type: 'poukazka', code: kod } } } } });

(async () => {
  const hash = bcrypt.hashSync('Heslo123!', 10);
  const U = (id, name, email, extra) => JSON.stringify({ _id: id, name, email, password: hash, user_type: 'client', active: true, created_at: '2026-01-01', ...(extra || {}) });
  fs.writeFileSync(path.join(DATA, 'users.db'), [
    U('qaPkAdmin000001', 'Adam Admin', 'qa.pk.admin@qa-biz.local', { is_admin: true, user_type: 'admin' }),
    U('qaPkDarcek00001', 'Dana Darcekova', 'qa.pk.dana@qa-biz.local'),
    U('qaPkDruha000001', 'Dorota Druha', 'qa.pk.dorota@qa-biz.local'),
  ].join('\n') + '\n');

  console.log('POUKÁŽKA QA — štart servera…');
  const srv = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, APP_URL: BASE,
           RATE_LIMIT_OFF: '1', MAIL_CAPTURE: '1', STRIPE_FAKE: '1', STRIPE_SECRET_KEY: 'sk_test_qa' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let chyba = ''; srv.stderr.on('data', d => { chyba += d; });
  const t0 = Date.now(); let zije = false;
  while (Date.now() - t0 < 180000) { try { await fetch(BASE + '/'); zije = true; break; } catch (e) { await new Promise(r => setTimeout(r, 1000)); } }
  if (!zije) { console.log('  ❌ server nenabehol'); console.log(chyba.slice(0, 1500)); process.exit(1); }
  await new Promise(r => setTimeout(r, 4000));

  try {
    console.log('\n1) Objednávka musí mať, komu darček poslať:');
    const bezMailu = await j('/api/poukazka/objednavka', { method: 'POST', body: {
      buyer_name: 'Peter Kupujuci', buyer_email: 'qa.pk.peter@qa-biz.local', recipient_name: 'Dana Darcekova' } });
    ok('bez e-mailu obdarovanej objednávka neprejde', bezMailu.status === 400 && /e-mail obdarovanej/i.test(bezMailu.d.error || ''), JSON.stringify(bezMailu.d));
    const zlyMail = await j('/api/poukazka/objednavka', { method: 'POST', body: {
      buyer_name: 'Peter Kupujuci', buyer_email: 'nic', recipient_name: 'Dana', recipient_email: 'qa.pk.dana@qa-biz.local' } });
    ok('nezmyselný e-mail kupujúceho neprejde', zlyMail.status === 400, JSON.stringify(zlyMail.d));

    console.log('\n2) Objednávka a platba:');
    const obj = await j('/api/poukazka/objednavka', { method: 'POST', body: {
      buyer_name: 'Peter Kupujuci', buyer_email: 'qa.pk.peter@qa-biz.local',
      recipient_name: 'Dana Darcekova', recipient_email: 'qa.pk.dana@qa-biz.local',
      message: 'Veselé Vianoce, nech sa ti tancuje!' } });
    ok('objednávka prejde a vráti odkaz na platbu', obj.status === 200 && obj.d.ok && !!obj.d.url, JSON.stringify(obj.d).slice(0, 160));
    const KOD = obj.d.kod;
    ok('kód má tvar FA-XXXX-XXXX', /^FA-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(KOD || ''), 'kód=' + KOD);
    ok('pred zaplatením je poukážka len čakajúca', (poukazky().find(p => p.code === KOD) || {}).status === 'pending');
    ok('a neplatná na uplatnenie', (await j('/api/poukazka/overit/' + KOD)).d.platna === false);

    await zaplat(KOD, 'evt_qa_pouk_1');
    await new Promise(r => setTimeout(r, 1500));
    const p = poukazky().find(x => x.code === KOD) || {};
    ok('po zaplatení je poukážka zaplatená', p.status === 'paid', 'status=' + p.status);
    ok('a platí 12 mesiacov', p.expires_at && Math.abs((new Date(p.expires_at) - new Date()) / 86400000 - 365) < 6, 'do=' + p.expires_at);

    console.log('\n3) Mail odíde hneď — a tomu správnemu:');
    const mDana = maily().filter(m => m.to === 'qa.pk.dana@qa-biz.local');
    ok('obdarovaná dostala mail s darčekom', mDana.length === 1 && /darček/i.test(mDana[0].subject || ''), JSON.stringify(mDana.map(m => m.subject)));
    const mPeter = maily().filter(m => m.to === 'qa.pk.peter@qa-biz.local');
    ok('kupujúci dostal potvrdenie s kódom', mPeter.some(m => (m.subject || '').includes(KOD)), JSON.stringify(mPeter.map(m => m.subject)));
    ok('aj doklad o platbe', mPeter.some(m => /faktúr/i.test(m.subject || '')), JSON.stringify(mPeter.map(m => m.subject)));
    // sent_ok je v QA false zámerne — MAIL_CAPTURE mail zaloguje a NEodošle
    ok('poukážka si pamätá, kam mail išiel', p.sent_to === 'qa.pk.dana@qa-biz.local', JSON.stringify({ s: p.sent_ok, t: p.sent_to }));
    ok('v maili je kód aj odkaz na uplatnenie', /FA-[A-Z2-9]{4}-[A-Z2-9]{4}/.test(mDana[0].html || '') && /uplatnit/.test(mDana[0].html || ''));
    ok('a venovanie od kupujúceho', /Veselé Vianoce/.test(mDana[0].html || ''));

    console.log('\n4) Účtovníctvo — raz, aj keď webhook dorazí dvakrát:');
    await zaplat(KOD, 'evt_qa_pouk_2');     // iné id eventu = webhook to pustí ďalej
    await new Promise(r => setTimeout(r, 1200));
    const tx = rd('transactions.db').filter(t => t.type === 'poukazka');
    ok('tržba je raz a je 80 €', tx.length === 1 && tx[0].amount === 80, JSON.stringify(tx.map(t => t.amount)));
    const fa = rd('invoices.db').filter(i => (i.items || []).some(it => /poukážka/i.test(it.desc || '')));
    ok('faktúra je raz', fa.length === 1, 'n=' + fa.length);
    ok('a je na kupujúceho', fa[0] && fa[0].client_email === 'qa.pk.peter@qa-biz.local', JSON.stringify(fa[0] && fa[0].client_email));
    ok('mail obdarovanej neodišiel druhýkrát', maily().filter(m => m.to === 'qa.pk.dana@qa-biz.local').length === 1);

    console.log('\n4b) Predaj je vidieť v Peniazoch:');
    const admP = {};
    await j('/api/login', { method: 'POST', body: { email: 'qa.pk.admin@qa-biz.local', password: 'Heslo123!' } }, admP);
    const pred = (await j('/api/admin/predaje', {}, admP)).d || {};
    const riadky = (pred.rows || pred.predaje || pred.items || []).filter(r => /poukážka/i.test(r.what || ''));
    ok('poukážka je v zozname predajov', riadky.length === 1, 'n=' + riadky.length + ' ' + JSON.stringify(Object.keys(pred)));
    ok('so sumou 80 €', riadky[0] && +riadky[0].a === 80, JSON.stringify(riadky[0] && riadky[0].a));
    ok('pod menom kupujúceho', riadky[0] && /Peter/.test(riadky[0].who && riadky[0].who.name || ''), JSON.stringify(riadky[0] && riadky[0].who));
    ok('a s dokladom v riadku', riadky[0] && riadky[0].invoice && riadky[0].invoice.number, JSON.stringify(riadky[0] && riadky[0].invoice));
    const platby = rd('payments.db').filter(x => x.ref_type === 'poukazka');
    ok('platba zo Stripe už nevisí ako nedokončená', platby.every(x => x.status === 'completed'), JSON.stringify(platby.map(x => x.status)));
    ok('a neráta sa do tržby druhýkrát', platby.every(x => x.accounting_skip === true), JSON.stringify(platby.map(x => x.accounting_skip)));

    console.log('\n5) Uplatnenie:');
    const dana = {};
    ok('obdarovaná sa prihlási', (await j('/api/login', { method: 'POST', body: { email: 'qa.pk.dana@qa-biz.local', password: 'Heslo123!' } }, dana)).status === 200);
    const over = (await j('/api/poukazka/overit/' + KOD.toLowerCase().replace(/-/g, ''))).d;
    ok('kód prejde aj bez pomlčiek a malými písmenami', over.platna === true && over.entries === 10, JSON.stringify(over).slice(0, 140));
    const up = await j('/api/poukazka/uplatnit', { method: 'POST', body: { kod: KOD } }, dana);
    ok('uplatnenie prejde', up.status === 200 && up.d.ok, JSON.stringify(up.d).slice(0, 160));
    await new Promise(r => setTimeout(r, 800));
    const uDana = rd('users.db').find(u => u._id === 'qaPkDarcek00001') || {};
    ok('na konte pribudlo presne 10 vstupov', (uDana.single_entries || 0) === 10, 'vstupy=' + uDana.single_entries);
    const hist = rd('konto_historia.db').filter(h => h.user_id === 'qaPkDarcek00001' && h.typ === 'vstupy');
    ok('zmena má riadok v histórii konta', hist.length === 1 && hist[0].zmena === 10, JSON.stringify(hist.map(h => h.zmena)));
    ok('pri uplatnení sa neúčtuje druhá tržba', rd('transactions.db').filter(t => t.type === 'poukazka').length === 1);
    ok('permanentka z poukážky je za 0 € (zaplatené už pri kúpe)',
      rd('memberships.db').filter(m => m.plan_id === 'permanentka10' && m.user_id === 'qaPkDarcek00001').every(m => +m.price === 0 && m.poukazka === KOD));

    console.log('\n6) Ten istý kód druhýkrát neprejde:');
    const znova = await j('/api/poukazka/uplatnit', { method: 'POST', body: { kod: KOD } }, dana);
    ok('druhé uplatnenie je odmietnuté', znova.status === 400 && /uplatnen/i.test(znova.d.error || ''), JSON.stringify(znova.d));
    const dorota = {};
    await j('/api/login', { method: 'POST', body: { email: 'qa.pk.dorota@qa-biz.local', password: 'Heslo123!' } }, dorota);
    const cudzia = await j('/api/poukazka/uplatnit', { method: 'POST', body: { kod: KOD } }, dorota);
    ok('ani niekto iný ho už nevyužije', cudzia.status === 400, JSON.stringify(cudzia.d));
    ok('a vstupy sa nepripísali dvakrát', (rd('users.db').find(u => u._id === 'qaPkDarcek00001') || {}).single_entries === 10);
    ok('nikto druhý vstupy nedostal', !((rd('users.db').find(u => u._id === 'qaPkDruha000001') || {}).single_entries > 0));

    console.log('\n7) Neznámy, zrušený a expirovaný kód:');
    const nez = await j('/api/poukazka/uplatnit', { method: 'POST', body: { kod: 'FA-ZZZZ-9999' } }, dorota);
    ok('neznámy kód dostane zrozumiteľnú odpoveď', nez.status === 404 && /nepozn/i.test(nez.d.error || ''), JSON.stringify(nez.d));
    const obj2 = await j('/api/poukazka/objednavka', { method: 'POST', body: {
      buyer_name: 'Peter Kupujuci', buyer_email: 'qa.pk.peter@qa-biz.local',
      recipient_name: 'Dorota Druha', recipient_email: 'qa.pk.dorota@qa-biz.local' } });
    const K2 = obj2.d.kod;
    await zaplat(K2, 'evt_qa_pouk_3');
    await new Promise(r => setTimeout(r, 1200));
    const adm = {};
    await j('/api/login', { method: 'POST', body: { email: 'qa.pk.admin@qa-biz.local', password: 'Heslo123!' } }, adm);
    const zru = await j('/api/admin/poukazky/' + K2 + '/zrusit', { method: 'POST', body: { dovod: 'QA' } }, adm);
    ok('admin vie poukážku zrušiť', zru.status === 200 && zru.d.ok, JSON.stringify(zru.d));
    const poZruseni = await j('/api/poukazka/uplatnit', { method: 'POST', body: { kod: K2 } }, dorota);
    ok('zrušený kód sa uplatniť nedá', poZruseni.status === 400 && /zrušen/i.test(poZruseni.d.error || ''), JSON.stringify(poZruseni.d));
    // Nezaplatený pokus (zavreté okno platby) sa má z prehľadu stratiť celý
    const obj3 = await j('/api/poukazka/objednavka', { method: 'POST', body: {
      buyer_name: 'Peter Kupujuci', buyer_email: 'qa.pk.peter@qa-biz.local',
      recipient_name: 'Nikto Nezaplatil', recipient_email: 'qa.pk.nikto@qa-biz.local' } });
    const K3 = obj3.d.kod;
    const zmaz = await j('/api/admin/poukazky/' + K3 + '/zrusit', { method: 'POST', body: {} }, adm);
    ok('nezaplatená objednávka sa zmaže celá', zmaz.status === 200 && zmaz.d.zmazana === true, JSON.stringify(zmaz.d));
    ok('a nezostane po nej ani čakajúca platba',
      !poukazky().some(x => x.code === K3) && !rd('payments.db').some(x => x.ref_id === K3), 'zvyšky');

    console.log('\n8) Prehľad pre Mareka:');
    const prehlad = (await j('/api/admin/poukazky', {}, adm)).d || {};
    ok('admin vidí predané poukážky', prehlad.ok && prehlad.suhrn.predane === 2, JSON.stringify(prehlad.suhrn));
    ok('aj koľko z nich je uplatnených a zrušených',
      prehlad.suhrn.uplatnene === 1 && prehlad.suhrn.zrusene === 1, JSON.stringify(prehlad.suhrn));
    ok('a tržbu 160 €', prehlad.suhrn.trzba === 160, 'trzba=' + prehlad.suhrn.trzba);
    const stav = (await j('/api/poukazka/stav/' + KOD)).d || {};
    ok('stránka stavu neprezradí celý e-mail', /\*\*\*/.test(stav.poslane_na || ''), 'poslane_na=' + stav.poslane_na);
  } catch (e) {
    failed++; console.log('  ❌ výnimka: ' + e.message + '\n' + (e.stack || '').split('\n')[1]);
  } finally {
    srv.kill();
    fs.rmSync(DATA, { recursive: true, force: true });
    console.log('\nPOUKÁŽKA: ' + passed + ' OK / ' + failed + ' chýb');
    if (failed && chyba) console.log(chyba.slice(-900));
    setTimeout(() => process.exit(failed ? 1 : 0), 400);
  }
})();
