// ═══════════════════════════════════════════════════════════════════════════════
// DARČEKOVÉ POUKÁŽKY — 10 vstupov na zumbu ako darček (december 2026)
//
// Poukážka NIE je nový mechanizmus vstupov. Je to len „predplatená permanentka":
// kupujúci zaplatí cenu plánu `permanentka10` (10 vstupov, 80 €) a dostane kód.
// Pri uplatnení sa zavolá tá istá activateMembership('permanentka10') ako pri
// bežnom nákupe v Obchode — vstupy, história konta aj oznámenie sú identické.
//
// Doručenie musí byť OKAMŽITÉ (na stránke sľubujeme mail ešte v deň objednania),
// preto fulfillment nebeží z ruky: volá ho Stripe webhook aj návrat z platby
// (poistka, keby webhook meškal). Obe cesty sú idempotentné cez zámok na stave.
// ═══════════════════════════════════════════════════════════════════════════════
const crypto = require('crypto');
const path   = require('path');

module.exports = function mountPoukazky(ctx){
  const { app, db, q, Datastore, DATA_DIR, auth, adminAuth, rlPublic, nowISO, today,
          APP_URL, sendMail, createInvoice, stripeApi, STRIPE_SECRET, metaCapi,
          activateMembership, MEMBERSHIP_PLANS } = ctx;

  const PLAN_ID  = 'permanentka10';
  const PLAN     = MEMBERSHIP_PLANS[PLAN_ID] || { price:80, entries:10, duration_days:90 };
  const CENA     = +PLAN.price || 80;
  const VSTUPY   = +PLAN.entries || 10;
  const DNI_PO_UPLATNENI = +PLAN.duration_days || 90;
  const PLATNOST_MESIACE = 12;              // dokedy sa dá poukážka uplatniť (Marek, 12/2026)

  db.poukazky = new Datastore({ filename: path.join(DATA_DIR, 'poukazky.db'), autoload: true });
  db.poukazky.ensureIndex({ fieldName:'code', unique:true });

  const esc  = (s,n=200) => String(s==null?'':s).slice(0,n).replace(/[<>]/g,'');
  const eur  = n => (Math.round(n*100)/100).toFixed(2).replace('.',',');
  const mail = s => String(s||'').toLowerCase().trim();
  const jeMail = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
  const base = () => APP_URL.replace(/\/$/,'');
  const denSk = iso => { try{ return new Date(iso).toLocaleDateString('sk-SK',{day:'numeric',month:'long',year:'numeric'}); }catch(e){ return String(iso||'').slice(0,10); } };
  // Kód bez znakov, ktoré sa pletú pri prepisovaní z papiera (0/O, 1/I/L)
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const skupina = n => Array.from({length:n}, () => ABC[crypto.randomInt(ABC.length)]).join('');
  const novyKod = () => 'FA-'+skupina(4)+'-'+skupina(4);
  async function unikatnyKod(){
    for(let i=0;i<20;i++){ const c=novyKod(); if(!await q.one(db.poukazky,{code:c})) return c; }
    return 'FA-'+Date.now().toString(36).toUpperCase().slice(-8);
  }
  // Klientka prepisuje kód z mailu alebo z papiera — ber ho s pomlčkami aj bez,
  // s predponou FA aj bez nej, malými aj veľkými písmenami. Pozor: samotné telo
  // kódu môže začínať na „FA", preto sa predpona odtrhne len pri dĺžke 10.
  const normKod = s => {
    let t = String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(t.length===10 && t.startsWith('FA')) t = t.slice(2);
    t = t.slice(0,8);
    return t.length===8 ? `FA-${t.slice(0,4)}-${t.slice(4)}` : 'FA-'+t;
  };
  // Mail sa z pohľadu kupujúceho nesmie prezradiť celý (stránku stavu otvorí ktokoľvek s kódom)
  const maskMail = e => { const [a,d]=String(e||'').split('@'); return a&&d ? a.slice(0,2)+'***@'+d : ''; };

  // Kto otvoril platbu a zavrel okno, nechal po sebe nezaplatenú objednávku. Stripe
  // takú session po 24 h zruší, takže ju potom už nikto nezaplatí — nech sa teda
  // nekopí v prehľade. Beží pri novej objednávke a pri otvorení admin prehľadu.
  async function upracNezaplatene(){
    try{
      const hranica = new Date(Date.now() - 24*60*60*1000).toISOString();
      const stare = (await q.find(db.poukazky,{status:'pending'})).filter(p=>String(p.created_at||'') < hranica);
      for(const p of stare){
        await q.remove(db.poukazky,{_id:p._id},{});
        if(p.stripe_session_id) await q.remove(db.payments,{stripe_session_id:p.stripe_session_id, status:'pending'},{multi:true}).catch(()=>{});
      }
      if(stare.length) console.log('🧹 Poukážky: zmazaných '+stare.length+' nezaplatených objednávok starších ako 24 h');
    }catch(e){ console.error('poukazky upratovanie:', e.message); }
  }
  setTimeout(()=>upracNezaplatene(), 60*1000).unref?.();

  async function notifyAdmins(title, body){
    for(const a of await q.find(db.users,{is_admin:true})){
      await q.insert(db.notifications,{user_id:a._id, type:'poukazka', title, body,
        read:false, created_at:nowISO()}).catch(()=>{});
    }
  }

  // ── Mail s poukážkou ───────────────────────────────────────────────────────
  function poukazkaHtml(p, {preKupujuceho=false}={}){
    const odkaz = `${base()}/uplatnit?kod=${encodeURIComponent(p.code)}`;
    const meno  = esc(p.recipient_name,80) || 'Ahoj';
    const odKoho = esc(p.buyer_name,80);
    const nadpis = preKupujuceho
      ? 'Poukážka je pripravená 🎁'
      : `${meno}, máš darček! 🎁`;
    const uvod = preKupujuceho
      ? `<p style="color:#e9e2d2;margin:0 0 14px">Ahoj <b>${esc(p.buyer_name,80)}</b>,</p>
         <p style="color:#c9c2b2;margin:0 0 14px">tu je darčeková poukážka pre <b>${meno}</b>. Môžeš jej poslať tento mail, preposlať kód alebo si poukážku <a href="${base()}/poukazka/tlac?kod=${encodeURIComponent(p.code)}" style="color:#C9A84C">vytlačiť a darovať osobne</a>.</p>`
      : `<p style="color:#e9e2d2;margin:0 0 14px">Ahoj <b>${meno}</b>,</p>
         <p style="color:#c9c2b2;margin:0 0 14px">${odKoho?`<b>${odKoho}</b> ti kúpil`:'Niekto ti kúpil'}${odKoho?'/a':''} darček — <b>${VSTUPY} vstupov na zumbu</b> vo Fusion Academy. 💃</p>`;
    const venovanie = p.message ? `
      <div style="background:#191510;border-left:3px solid #C9A84C;padding:14px 16px;margin:0 0 18px;
                  color:#e8e2d4;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(p.message,600)}</div>` : '';
    return `<!doctype html><html lang="sk"><body style="margin:0;background:#0a0a0a;font-family:Arial,Helvetica,sans-serif">
      <div style="max-width:600px;margin:0 auto;background:#111;padding:28px">
        <div style="font-size:22px;color:#fff;font-weight:700;letter-spacing:.5px">FUSION <span style="color:#C9A84C">ACADEMY</span></div>
        <img src="${base()}/img/poukazka-vianoce.jpg" width="544" alt="Darčeková poukážka Fusion Academy — ${VSTUPY} vstupov na zumbu za ${eur(CENA)} €"
             style="display:block;width:100%;max-width:544px;height:auto;border:0;border-radius:14px;margin:20px 0 18px">
        <h1 style="color:#fff;font-size:24px;margin:0 0 14px">${nadpis}</h1>
        ${uvod}
        ${venovanie}
        <div style="border:1px dashed #C9A84C;border-radius:14px;padding:20px 16px;margin:0 0 18px;text-align:center;background:#16120a">
          <div style="color:#c9c2b2;font-size:12px;letter-spacing:.14em">TVOJ KÓD</div>
          <div style="color:#fff;font-size:28px;font-weight:800;letter-spacing:3px;margin:8px 0 4px;font-family:'Courier New',monospace">${p.code}</div>
          <div style="color:#C9A84C;font-size:14px;font-weight:700">${VSTUPY} vstupov na zumbu · hodnota ${eur(p.amount||CENA)} €</div>
        </div>
        <p style="margin:0 0 20px;text-align:center">
          <a href="${odkaz}" style="background:#C9A84C;color:#111;text-decoration:none;padding:14px 26px;
             border-radius:10px;font-weight:800;display:inline-block">Uplatniť poukážku →</a></p>
        <div style="color:#c9c2b2;font-size:14px;line-height:1.75">
          <b style="color:#fff">Ako na to:</b><br>
          1. Klikni na tlačidlo vyššie (alebo otvor <span style="color:#C9A84C">${base()}/uplatnit</span>).<br>
          2. Ak ešte nemáš účet, vytvoríš si ho za minútu — stačí meno, mail a heslo.<br>
          3. Zadáš kód a na konto sa ti pripíše ${VSTUPY} vstupov. Potom sa už len prihlasuješ na hodiny v appke.
        </div>
        <div style="color:#8e887a;font-size:12.5px;line-height:1.7;margin-top:20px;border-top:1px solid #2a2a2a;padding-top:16px">
          Poukážku treba uplatniť do <b style="color:#c9c2b2">${denSk(p.expires_at)}</b>. Po uplatnení máš na vyčerpanie vstupov ${DNI_PO_UPLATNENI} dní.<br>
          Vstupy platia na bežné hodiny zumby v Detve, Zvolene, Banskej Bystrici, Brezne a Korytárkach.<br>
          Otázky? Zavolaj na 0904 31 51 51.
        </div>
      </div></body></html>`;
  }

  async function posliPoukazku(p){
    const komu = p.delivery==='buyer' ? p.buyer_email : p.recipient_email;
    if(!komu) return false;
    const preKupujuceho = p.delivery==='buyer';
    const predmet = preKupujuceho
      ? `🎁 Darčeková poukážka pre ${esc(p.recipient_name,60)} — kód ${p.code}`
      : `🎁 Máš darček — ${VSTUPY} vstupov na zumbu`;
    // priorita 1 = transakčný mail, ide vždy (strop si drží marketing)
    const ok = await sendMail(komu, predmet, poukazkaHtml(p,{preKupujuceho}), {priority:1, template:'poukazka'});
    await q.update(db.poukazky,{_id:p._id},{$set:{sent_at:nowISO(), sent_to:komu, sent_ok:!!ok}});
    return ok;
  }

  // Potvrdenie kupujúcemu, keď poukážka išla rovno obdarovanej
  async function posliPotvrdenie(p){
    if(p.delivery==='buyer') return false;
    if(!p.buyer_email || mail(p.buyer_email)===mail(p.recipient_email)) return false;
    const html = `<!doctype html><html lang="sk"><body style="margin:0;background:#0a0a0a;font-family:Arial,Helvetica,sans-serif">
      <div style="max-width:600px;margin:0 auto;background:#111;padding:28px">
        <div style="font-size:22px;color:#fff;font-weight:700">FUSION <span style="color:#C9A84C">ACADEMY</span></div>
        <div style="margin:22px 0 8px;color:#C9A84C;font-size:13px;letter-spacing:.12em">POTVRDENIE — ZAPLATENÉ</div>
        <h1 style="color:#fff;font-size:23px;margin:0 0 14px">Darček je na ceste 🎁</h1>
        <p style="color:#c9c2b2;margin:0 0 14px">Ahoj <b>${esc(p.buyer_name,80)}</b>,</p>
        <p style="color:#c9c2b2;margin:0 0 14px">poukážku na <b>${VSTUPY} vstupov na zumbu</b> sme práve poslali na <b>${esc(p.recipient_email,120)}</b>${p.recipient_name?` (${esc(p.recipient_name,80)})`:''}. Zaplatené <b>${eur(p.amount||CENA)} €</b>, doklad ti príde zvlášť.</p>
        <div style="border:1px dashed #C9A84C;border-radius:12px;padding:16px;margin:0 0 18px;text-align:center;background:#16120a">
          <div style="color:#c9c2b2;font-size:12px;letter-spacing:.14em">KÓD POUKÁŽKY</div>
          <div style="color:#fff;font-size:24px;font-weight:800;letter-spacing:3px;margin-top:6px;font-family:'Courier New',monospace">${p.code}</div>
        </div>
        <p style="color:#c9c2b2;margin:0 0 14px">Kód si odlož — keby mail medzi sviatkami zapadol, stačí ho preposlať. Alebo si poukážku <a href="${base()}/poukazka/tlac?kod=${encodeURIComponent(p.code)}" style="color:#C9A84C">vytlač</a> a daj ju osobne.</p>
        <p style="color:#8e887a;font-size:12.5px;line-height:1.7;margin-top:20px;border-top:1px solid #2a2a2a;padding-top:16px">
          Uplatniť sa dá do ${denSk(p.expires_at)}. Otázky? 0904 31 51 51.</p>
      </div></body></html>`;
    return await sendMail(p.buyer_email, `✅ Poukážka odoslaná — kód ${p.code}`, html, {priority:1, template:'poukazka_potvrdenie'});
  }

  // ── Fulfillment po zaplatení (webhook aj návrat z platby) ───────────────────
  async function fulfillPoukazka(code){
    const kod = String(code||'').toUpperCase();
    const claimed = await q.update(db.poukazky,{code:kod, status:'pending'},{$set:{status:'paid', paid_at:nowISO()}});
    let p = await q.one(db.poukazky,{code:kod});
    if(!p) return {ok:false, error:'Poukážka nenájdená'};
    if(!claimed) return {ok:true, already:true, poukazka:p};

    const expires = new Date(); expires.setMonth(expires.getMonth()+PLATNOST_MESIACE);
    await q.update(db.poukazky,{_id:p._id},{$set:{expires_at:expires.toISOString()}});
    p = await q.one(db.poukazky,{_id:p._id});

    await posliPoukazku(p).catch(e=>console.error('poukazka mail:', e.message));
    await posliPotvrdenie(p).catch(e=>console.error('poukazka potvrdenie:', e.message));

    // Účtovníctvo: tržba teraz, pri uplatnení sa už nič neúčtuje (vstupy sú predplatené)
    const ucet = p.buyer_user_id ? await q.one(db.users,{_id:p.buyer_user_id})
                                 : await q.one(db.users,{email:mail(p.buyer_email)});
    try{
      await q.insert(db.transactions,{ type:'poukazka', user_id:ucet?._id||null, user_name:p.buyer_name||'—',
        // Poukážku kupujú aj ľudia bez účtu, takže meno a kontakt kupujúceho musia
        // byť priamo na transakcii — inak by predaj v sekcii Peniaze nemal komu
        // patriť a nenašiel by sa k nemu doklad.
        client_name:p.buyer_name||'—', client_email:p.buyer_email||'',
        amount:+p.amount||CENA, payment_method:'stripe', plan_id:PLAN_ID,
        note:`Darčeková poukážka ${p.code} — ${VSTUPY} vstupov${p.recipient_name?' pre '+p.recipient_name:''}`,
        created_at:nowISO(), month:today().slice(0,7) });
    }catch(e){ console.error('poukazka tx:', e.message); }
    try{
      await createInvoice({ user_id:ucet?._id||null, client_name:p.buyer_name, client_email:p.buyer_email,
        items:[{desc:`Darčeková poukážka — ${VSTUPY} vstupov na zumbu (kód ${p.code})`, qty:1, total:+p.amount||CENA}],
        total:+p.amount||CENA, method:'Stripe (karta / Apple Pay / Google Pay)' });
    }catch(e){ console.error('poukazka faktúra:', e.message); }
    // Platba zo Stripe ostala v db.payments ako „pending" — po zaplatení ju uzavrieme,
    // nech v zozname platieb nevisí ako nedokončená. Do tržby sa neráta
    // (accounting_skip), tú nesie transakcia vyššie — inak by bol predaj dvakrát.
    try{
      if(p.stripe_session_id) await q.update(db.payments,{stripe_session_id:p.stripe_session_id},
        {$set:{status:'completed', captured_at:nowISO(), accounting_skip:true}},{multi:true});
    }catch(e){ console.error('poukazka platba:', e.message); }
    try{ if(metaCapi) metaCapi('Purchase',{email:p.buyer_email, value:+p.amount||CENA,
      event_id:'pouk_'+p.code}).catch(()=>{}); }catch(e){}
    await notifyAdmins('🎁 Predaná darčeková poukážka — '+eur(p.amount||CENA)+' €',
      `${p.buyer_name||'—'} kúpil(a) poukážku pre ${p.recipient_name||'—'} · kód ${p.code}`);
    console.log('🎁 Poukážka zaplatená a odoslaná: '+p.code);
    return {ok:true, poukazka:p};
  }

  // ── Objednávka + Stripe checkout (bez prihlásenia) ─────────────────────────
  app.post('/api/poukazka/objednavka', rlPublic, async(req,res)=>{
    try{
      const buyer_name  = esc(req.body.buyer_name,120).trim();
      const buyer_email = mail(esc(req.body.buyer_email,120));
      const recipient_name  = esc(req.body.recipient_name,120).trim();
      const delivery = req.body.delivery==='buyer' ? 'buyer' : 'recipient';
      const recipient_email = mail(esc(req.body.recipient_email,120));
      const message = esc(req.body.message,600).trim();

      if(!buyer_name || !buyer_email) return res.status(400).json({error:'Zadaj svoje meno a e-mail.'});
      if(!jeMail(buyer_email))        return res.status(400).json({error:'Tvoj e-mail nevyzerá správne.'});
      if(!recipient_name)             return res.status(400).json({error:'Zadaj meno obdarovanej.'});
      if(delivery==='recipient'){
        if(!recipient_email)          return res.status(400).json({error:'Zadaj e-mail obdarovanej — poukážku jej pošleme hneď po zaplatení.'});
        if(!jeMail(recipient_email))  return res.status(400).json({error:'E-mail obdarovanej nevyzerá správne.'});
      }
      if(!STRIPE_SECRET) return res.status(400).json({error:'Platby nie sú momentálne dostupné. Zavolaj nám na 0904 31 51 51.'});
      upracNezaplatene().catch(()=>{});

      const code = await unikatnyKod();
      const p = await q.insert(db.poukazky,{
        code, status:'pending', amount:CENA, entries:VSTUPY, plan_id:PLAN_ID,
        buyer_name, buyer_email, buyer_user_id: req.session?.uid || null,
        recipient_name, recipient_email: delivery==='recipient' ? recipient_email : '',
        message, delivery, source: req.body.source==='app' ? 'app' : 'web',
        created_at:nowISO(), paid_at:null, expires_at:null, used_at:null, used_by:null
      });

      const params = {
        'mode':'payment',
        'line_items[0][quantity]':1,
        'line_items[0][price_data][currency]':'eur',
        'line_items[0][price_data][unit_amount]':Math.round(CENA*100),
        'line_items[0][price_data][product_data][name]':`Darčeková poukážka — ${VSTUPY} vstupov na zumbu`,
        'customer_email':buyer_email,
        'metadata[type]':'poukazka',
        'metadata[code]':code,
        'success_url':`${base()}/poukazka/hotovo?kod=${encodeURIComponent(code)}`,
        'cancel_url':`${base()}/poukazka?zrusene=1`
      };
      // QA hook (konvencia STRIPE_FAKE): bez siete, fulfillment prežene test
      const r = process.env.STRIPE_FAKE==='1'
        ? { status:200, body:{ id:'fake_pouk_'+code, url:`${base()}/poukazka/hotovo?kod=${encodeURIComponent(code)}` } }
        : await stripeApi('checkout/sessions', params, 'POST');
      if(r.status>=400 || !r.body?.url){
        await q.update(db.poukazky,{_id:p._id},{$set:{status:'failed', error:String(r.body?.error?.message||'stripe')}});
        return res.status(400).json({error:r.body?.error?.message||'Platbu sa nepodarilo založiť'});
      }
      await q.update(db.poukazky,{_id:p._id},{$set:{stripe_session_id:r.body.id}});
      await q.insert(db.payments,{stripe_session_id:r.body.id, user_id:req.session?.uid||null, amount:CENA, currency:'EUR',
        plan_name:'Darčeková poukážka', description:`Darčeková poukážka ${code}`, ref_id:code, ref_type:'poukazka',
        provider:'stripe', method:'card', status:'pending', created_at:nowISO()}).catch(()=>{});
      try{ if(metaCapi) metaCapi('InitiateCheckout',{email:buyer_email, value:CENA, event_id:'icp_'+code}).catch(()=>{}); }catch(e){}
      res.json({ok:true, url:r.body.url, kod:code});
    }catch(e){ res.status(500).json({error:e.message}); }
  });

  // ── Stav objednávky po návrate z platby (poistka, keby webhook meškal) ──────
  app.get('/api/poukazka/stav/:kod', async(req,res)=>{
    try{
      const kod = String(req.params.kod||'').toUpperCase().slice(0,20);
      let p = await q.one(db.poukazky,{code:kod});
      if(!p) return res.status(404).json({error:'Poukážka nenájdená'});
      if(p.status==='pending' && p.stripe_session_id && STRIPE_SECRET && process.env.STRIPE_FAKE!=='1'){
        const r = await stripeApi('checkout/sessions/'+encodeURIComponent(p.stripe_session_id), null, 'GET');
        if(r.body?.payment_status==='paid'){ await fulfillPoukazka(kod); p = await q.one(db.poukazky,{code:kod}); }
      }
      res.json({ ok:true, kod:p.code, status:p.status, amount:+p.amount||CENA, entries:p.entries||VSTUPY,
        recipient_name:p.recipient_name||'', buyer_name:p.buyer_name||'', message:p.message||'',
        delivery:p.delivery||'recipient', poslane_na: maskMail(p.sent_to||p.recipient_email||p.buyer_email),
        expires_at:p.expires_at||null, used:!!p.used_at, used_at:p.used_at||null,
        platnost_po_uplatneni_dni: DNI_PO_UPLATNENI });
    }catch(e){ res.status(500).json({error:e.message}); }
  });

  // ── Overenie kódu pred uplatnením (aj bez účtu) ────────────────────────────
  app.get('/api/poukazka/overit/:kod', async(req,res)=>{
    try{
      const kod = normKod(req.params.kod);
      const p = await q.one(db.poukazky,{code:kod});
      if(!p || p.status==='pending' || p.status==='failed')
        return res.json({ok:true, platna:false, dovod:'neznamy', text:'Taký kód nepoznáme. Skontroluj, či si ho prepísal(a) presne tak, ako je v maile.'});
      if(p.status==='cancelled') return res.json({ok:true, platna:false, dovod:'zrusena', text:'Táto poukážka bola zrušená. Ozvi sa nám na 0904 31 51 51.'});
      if(p.used_at) return res.json({ok:true, platna:false, dovod:'uplatnena',
        text:`Táto poukážka už bola uplatnená ${denSk(p.used_at)}.`});
      if(p.expires_at && new Date(p.expires_at) < new Date()) return res.json({ok:true, platna:false, dovod:'expirovana',
        text:`Platnosť poukážky uplynula ${denSk(p.expires_at)}. Napíš nám, skúsime to vyriešiť.`});
      res.json({ ok:true, platna:true, kod:p.code, entries:p.entries||VSTUPY,
        od: p.buyer_name||'', pre: p.recipient_name||'', message:p.message||'',
        expires_at:p.expires_at||null, platnost_po_uplatneni_dni: DNI_PO_UPLATNENI });
    }catch(e){ res.status(500).json({error:e.message}); }
  });

  // ── Uplatnenie (prihlásená klientka) ───────────────────────────────────────
  app.post('/api/poukazka/uplatnit', auth, async(req,res)=>{
    try{
      const kod = normKod(req.body.kod);
      const p = await q.one(db.poukazky,{code:kod});
      if(!p || p.status==='pending' || p.status==='failed') return res.status(404).json({error:'Taký kód nepoznáme. Skontroluj, či je prepísaný presne ako v maile.'});
      if(p.status==='cancelled') return res.status(400).json({error:'Táto poukážka bola zrušená. Ozvi sa nám na 0904 31 51 51.'});
      if(p.used_at) return res.status(400).json({error:`Táto poukážka už bola uplatnená ${denSk(p.used_at)}.`});
      if(p.expires_at && new Date(p.expires_at) < new Date()) return res.status(400).json({error:`Platnosť poukážky uplynula ${denSk(p.expires_at)}.`});

      // Zámok: dve okná / dvojklik nesmú pripísať vstupy dvakrát
      const claimed = await q.update(db.poukazky,{code:p.code, status:'paid', used_at:null},
        {$set:{status:'used', used_at:nowISO(), used_by:req.session.uid}});
      if(!claimed) return res.status(400).json({error:'Táto poukážka už bola uplatnená.'});

      const u = await q.one(db.users,{_id:req.session.uid});
      try{
        // tá istá cesta ako kúpa permanentky v Obchode — vstupy, história aj oznámenie
        await activateMembership(req.session.uid, PLAN_ID, PLAN.duration_days);
      }catch(e){
        await q.update(db.poukazky,{code:p.code},{$set:{status:'paid', used_at:null, used_by:null}});
        console.error('poukazka uplatnenie:', e.message);
        return res.status(500).json({error:'Vstupy sa nepodarilo pripísať. Skús to o chvíľu znova alebo nám zavolaj.'});
      }
      // Poukážka je predplatená — v tržbách bola už pri kúpe, preto 0 € a príznak darčeka
      const mm = (await q.find(db.memberships,{user_id:req.session.uid, plan_id:PLAN_ID, status:'bundle'}))
        .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];
      if(mm) await q.update(db.memberships,{_id:mm._id},{$set:{price:0, gift:true, poukazka:p.code}}).catch(()=>{});
      await q.update(db.poukazky,{code:p.code},{$set:{used_by_name:u?.name||'', used_by_email:u?.email||''}});

      const cerstvy = await q.one(db.users,{_id:req.session.uid});
      await notifyAdmins('🎁 Uplatnená poukážka '+p.code, `${u?.name||'klientka'} si pripísala ${p.entries||VSTUPY} vstupov (darček od ${p.buyer_name||'—'}).`);
      // Darcovi urobí radosť vedieť, že darček dorazil
      if(p.buyer_email && mail(p.buyer_email)!==mail(u?.email||'')){
        sendMail(p.buyer_email, '🎁 Tvoj darček potešil', `<!doctype html><html lang="sk"><body style="margin:0;background:#0a0a0a;font-family:Arial,Helvetica,sans-serif">
          <div style="max-width:600px;margin:0 auto;background:#111;padding:28px">
            <div style="font-size:22px;color:#fff;font-weight:700">FUSION <span style="color:#C9A84C">ACADEMY</span></div>
            <h1 style="color:#fff;font-size:23px;margin:20px 0 14px">Darček dorazil 💛</h1>
            <p style="color:#c9c2b2;margin:0 0 14px">Ahoj <b>${esc(p.buyer_name,80)}</b>,</p>
            <p style="color:#c9c2b2;margin:0 0 14px"><b>${esc(p.recipient_name,80)||'Obdarovaná'}</b> si práve uplatnila tvoju poukážku a má na konte ${p.entries||VSTUPY} vstupov na zumbu. Ďakujeme, že si jej spravil(a) radosť. 🎁</p>
            <p style="color:#8e887a;font-size:12.5px;margin-top:20px;border-top:1px solid #2a2a2a;padding-top:16px">Fusion Academy · 0904 31 51 51</p>
          </div></body></html>`, {priority:2, template:'poukazka_uplatnena'}).catch(()=>{});
      }
      res.json({ ok:true, entries:p.entries||VSTUPY, zostatok:+(cerstvy?.single_entries||0),
        platnost_dni: DNI_PO_UPLATNENI, od:p.buyer_name||'' });
    }catch(e){ res.status(500).json({error:e.message}); }
  });

  // ── Admin ──────────────────────────────────────────────────────────────────
  app.get('/api/admin/poukazky', adminAuth, async(req,res)=>{
    try{
      await upracNezaplatene();
      const all = (await q.find(db.poukazky,{})).filter(p=>p.status!=='failed')
        .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
      // Predané = všetko, čo je naozaj zaplatené, aj keď sa poukážka neskôr zrušila —
      // peniaze prišli a tržba v účtovníctve ostáva (prípadný refund rieši Stripe).
      const zaplatene = all.filter(p=>!!p.paid_at);
      res.json({ ok:true,
        suhrn:{ predane:zaplatene.length, trzba:+zaplatene.reduce((s,p)=>s+(+p.amount||0),0).toFixed(2),
                neuplatnene:all.filter(p=>p.status==='paid').length,
                uplatnene:all.filter(p=>p.status==='used').length,
                zrusene:all.filter(p=>p.status==='cancelled').length,
                cakajuce:all.filter(p=>p.status==='pending').length },
        poukazky: all.slice(0,300).map(p=>({ kod:p.code, status:p.status, suma:+p.amount||0,
          kupil:p.buyer_name||'', kupil_mail:p.buyer_email||'', pre:p.recipient_name||'', pre_mail:p.recipient_email||'',
          dorucenie:p.delivery||'recipient', poslane:!!p.sent_ok, poslane_na:p.sent_to||'',
          vytvorene:p.created_at||null, zaplatene:p.paid_at||null, platna_do:p.expires_at||null,
          uplatnena:p.used_at||null, uplatnila:p.used_by_name||'' })) });
    }catch(e){ res.status(500).json({error:e.message}); }
  });
  // Mail sa stratil / klientka ho nenašla → pošli znova (voliteľne na iný mail)
  app.post('/api/admin/poukazky/:kod/poslat-znova', adminAuth, async(req,res)=>{
    try{
      const p = await q.one(db.poukazky,{code:String(req.params.kod||'').toUpperCase()});
      if(!p) return res.status(404).json({error:'Poukážka nenájdená'});
      if(p.status!=='paid') return res.status(400).json({error:'Poslať sa dá len zaplatená a neuplatnená poukážka.'});
      const novy = mail(esc(req.body.email,120));
      if(novy && !jeMail(novy)) return res.status(400).json({error:'Neplatný e-mail.'});
      const cil = novy || (p.delivery==='buyer' ? p.buyer_email : p.recipient_email);
      const ok = await sendMail(cil, `🎁 Darčeková poukážka — kód ${p.code}`,
        poukazkaHtml(p,{preKupujuceho: p.delivery==='buyer'}), {priority:1, template:'poukazka'});
      await q.update(db.poukazky,{_id:p._id},{$set:{sent_at:nowISO(), sent_to:cil, sent_ok:!!ok}});
      res.json({ok:!!ok, poslane_na:cil});
    }catch(e){ res.status(500).json({error:e.message}); }
  });
  // Zrušenie (refund rieši admin v Stripe, tu sa kód len zneplatní)
  app.post('/api/admin/poukazky/:kod/zrusit', adminAuth, async(req,res)=>{
    try{
      const p = await q.one(db.poukazky,{code:String(req.params.kod||'').toUpperCase()});
      if(!p) return res.status(404).json({error:'Poukážka nenájdená'});
      if(p.used_at) return res.status(400).json({error:'Uplatnenú poukážku už zrušiť nejde.'});
      // Nezaplatená objednávka nie je poukážka, len nedokončený pokus (zavreté okno,
      // skúšobná objednávka) — nech sa v prehľade nekopia, maže sa celá aj s platbou.
      if(p.status==='pending'){
        await q.remove(db.poukazky,{_id:p._id},{});
        if(p.stripe_session_id) await q.remove(db.payments,{stripe_session_id:p.stripe_session_id, status:'pending'},{multi:true}).catch(()=>{});
        return res.json({ok:true, zmazana:true});
      }
      await q.update(db.poukazky,{_id:p._id},{$set:{status:'cancelled', cancelled_at:nowISO(),
        cancel_reason:esc(req.body.dovod,200)}});
      res.json({ok:true});
    }catch(e){ res.status(500).json({error:e.message}); }
  });

  return { fulfillPoukazka, PLATNOST_MESIACE, CENA, VSTUPY };
};
