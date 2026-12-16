/**
 * Náhľad mailov darčekovej poukážky — presne to, čo klientke a kupujúcemu odíde.
 *
 * Spustí izolovanú inštanciu (vlastná DB v temp, MAIL_CAPTURE=1 → nič sa neodošle),
 * objedná a „zaplatí" poukážku a uloží HTML oboch mailov do zadaného priečinka.
 *
 * Spustenie:  node qa/poukazka-maily.js <priečinok pre výstup>
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const OUT = process.argv[2];
if(!OUT){ console.error('Chýba priečinok pre výstup.'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

const PORT = +process.env.NAHLAD_PORT || 4593;
const BASE = 'http://localhost:' + PORT;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-maily-pouk-'));

const rd = f => { const m = {}; try { fs.readFileSync(path.join(DATA, f), 'utf8').split('\n').filter(Boolean).forEach(l => { try { const o = JSON.parse(l); if (!o._id) return; if (o.$$deleted) delete m[o._id]; else m[o._id] = o; } catch (e) {} }); } catch (e) {} return Object.values(m); };

const srv = spawn(process.execPath, ['server.js'], {
  cwd: path.join(__dirname, '..'),
  env: { ...process.env, PORT:String(PORT), DATA_DIR:DATA, APP_URL:'https://app.fusionacademy.sk',
         RATE_LIMIT_OFF:'1', MAIL_CAPTURE:'1', STRIPE_FAKE:'1', STRIPE_SECRET_KEY:'sk_test_nahlad' },
  stdio: ['ignore','ignore','pipe'],
});
let chyba = ''; srv.stderr.on('data', d => { chyba += d; });

(async () => {
  const t0 = Date.now();
  while(Date.now()-t0 < 120000){ try{ await fetch(BASE+'/'); break; }catch(e){ await new Promise(r=>setTimeout(r,800)); } }
  const r = await fetch(BASE+'/api/poukazka/objednavka', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ buyer_name:'Martin Novák', buyer_email:'kupujuci@priklad.sk',
      recipient_name:'Janka Nováková', recipient_email:'obdarovana@priklad.sk',
      message:'Veselé Vianoce, Janka! Nech sa ti tancuje celý rok. 💛' }) });
  const d = await r.json();
  await fetch(BASE+'/api/stripe/webhook', { method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ id:'evt_maily_'+Date.now(), type:'checkout.session.completed',
      data:{ object:{ id:'fake_pouk_'+d.kod, payment_status:'paid', amount_total:8000,
                      metadata:{ type:'poukazka', code:d.kod } } } }) });
  await new Promise(r=>setTimeout(r, 2500));

  const maily = rd('mail_log.db');
  const ulož = (m, subor) => {
    if(!m || !m.html) return null;
    // pixel na meranie otvorení a preklikové odkazy v náhľade nechceme
    const html = String(m.html).replace(/<img[^>]*\/api\/mail\/open\/[^>]*>/g,'');
    const cesta = path.join(OUT, subor);
    fs.writeFileSync(cesta, `<!-- Predmet: ${m.subject} · komu: ${m.to} -->\n` + html);
    return cesta;
  };
  const darcek = maily.find(m => /dar(č|c)ek/i.test(m.subject||'') && m.to === 'obdarovana@priklad.sk');
  const potvrd = maily.find(m => m.to === 'kupujuci@priklad.sk' && /Pouk/i.test(m.subject||''));
  const faktura = maily.find(m => m.to === 'kupujuci@priklad.sk' && /faktúr/i.test(m.subject||''));
  console.log('kód: ' + d.kod);
  console.log('1 obdarovanej:  ' + ulož(darcek, 'mail-1-darcek-obdarovanej.html') + '  · predmet: ' + (darcek&&darcek.subject));
  console.log('2 kupujúcemu:   ' + ulož(potvrd, 'mail-2-potvrdenie-kupujucemu.html') + '  · predmet: ' + (potvrd&&potvrd.subject));
  console.log('3 doklad:       ' + (faktura ? faktura.subject : '—'));

  srv.kill();
  fs.rmSync(DATA, { recursive:true, force:true });
  if(chyba) console.log(chyba.slice(-300));
  setTimeout(()=>process.exit(0), 300);
})();
