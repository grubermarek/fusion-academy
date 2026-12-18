'use strict';
const {createHash,randomUUID,randomBytes,createHmac}=require('node:crypto');
const Plan=require('./idem-plan.cjs');
const origin='https://idemtancovat.sk';
const pages=['index',...Object.keys(Plan.cities)].map(k=>k+'.html');
module.exports=function mount(app,port){
 if(!Number.isInteger(+port)||+port<1||+port>65535)throw Error('Invalid port');
 const key=process.env.IDEM_KEY||randomBytes(32).toString('hex');
 if(key.length<32)throw Error('Invalid booking bridge configuration');
 process.env.IDEM_KEY=key;
 // Match the offer shown to this browser without depending on third-party cookies.
 const sign=(at,variant)=>createHmac('sha256',key).update('offer-v1:'+at+':'+(variant||'')).digest('base64url');
 const ticket=(variant,at=Date.now())=>at+'.'+sign(at,variant);
 function validOffer(value,variant){
   if(typeof value!=='string'||value.length>75)return false;
   const at=Number(value.split('.')[0]);
   return Number.isSafeInteger(at)&&at<=Date.now()&&at>Date.now()-2*3600000&&ticket(variant,at)===value;
 }
 async function upstream(url,options){
   const u=new URL(url);
   if(u.origin!=='https://app.fusionacademy.sk'||!u.pathname.startsWith('/api/'))throw Error('Invalid destination');
   return fetch('http://127.0.0.1:'+port+u.pathname+u.search,options);
 }
const events=new Set('lp_view lp_city lp_termin form_view form_start form_submit register_err video_start video_half cta_click lp_mesta lp_terminy lp_prazdno lp_plne lp_chyba lp_dopyt lp_dopyt_ok'.split(' '));
const check=(condition,status=400)=>{if(!condition)throw Object.assign(Error(),{status})};
function attribution(b){
 const a=b.attr||{},out={};if(b.measure!==true||!/^[a-f0-9-]{36}$/.test(a.vid))return null;
 for(const k of ['utm_source','utm_medium','utm_campaign','utm_id','utm_content','utm_term','gclid','last_utm_content','last_utm_term'])if(typeof a[k]==='string'&&/^[\p{L}\d +_.-]{1,180}$/u.test(a[k]))out[k]=a[k];
 if(typeof a.fbclid==='string'&&/^[A-Za-z0-9._-]{1,1024}$/.test(a.fbclid))out.fbclid=a.fbclid;
 out.landing=origin+(pages.some(k=>'/'+k===a.landing||'/'+k.replace('.html','')===a.landing)?a.landing:'/');
 if(Number.isFinite(Date.parse(a.click_at)))out.click_at=new Date(a.click_at).toISOString();out.vid=a.vid;return out
}
 const limits=new Map(),progress=new Set();
 app.use('/idem',async(req,res)=>{
 let lock;
 const send=(status,body)=>body?res.status(status).json(body):res.status(status).end();
 res.set('Cache-Control','private, no-store');res.vary('Origin');
 try{
   const op=req.path.slice(1);
   check(['book','schedule','event','lead','revoke'].includes(op),404);
   check(req.headers.origin===origin,403);
   res.set('Access-Control-Allow-Origin',origin);
   const method=op==='schedule'?'GET':'POST';
   if(req.method==='OPTIONS'){
     check(req.headers['access-control-request-method']===method,405);
     res.set('Access-Control-Allow-Methods',method);
     res.set('Access-Control-Allow-Headers','Content-Type');
     res.set('Access-Control-Max-Age','600');return send(204);
   }
   check(req.method===method,405);
   const address=req.ip;
   check(require('node:net').isIP(address||''),403);
 const group=op==='event'?200:op==='schedule'?50:10;
 const now=Date.now();if(limits.size>1000)for(const [k,v] of limits)if(v.until<now)limits.delete(k);
 const k=address+'|'+group,bucket=limits.get(k);
 if(!bucket||bucket.until<now)limits.set(k,{until:now+60000,count:1});else check(++bucket.count<=group,429);
 let b={};if(op!=='schedule'){
 check(req.headers.origin===origin&&req.headers['content-type']?.split(';')[0]==='application/json',403);
 let raw='';req.setEncoding('utf8');for await(const chunk of req){raw+=chunk;check(raw.length<8192,413)}
 try{b=JSON.parse(raw)}catch{check(false)}check(b&&typeof b==='object')
 }
 const a=attribution(b),cookies=[];
 if(a){
 cookies.push('fa_vid='+a.vid,'fa_zdroj='+Buffer.from(JSON.stringify(a)).toString('base64url'));
 if(a.last_utm_content)cookies.push('fa_ad='+encodeURIComponent(a.last_utm_content+'|'+(a.last_utm_term||'')));
 }
 let ab;
 if(op==='book'&&b.offer_id&&validOffer(b.offer_id,b.variant))ab=b.variant;
 async function call(p,body,encoded=false){
 const h={'x-forwarded-for':address,'x-idem-key':key,'x-idem-consent':a?'yes':'no','user-agent':req.headers['user-agent']||'Idem','cookie':[...cookies,...(['bez_karty','karta'].includes(ab)?['fa_ab='+ab]:[])].join('; ')};
 if(body)h['content-type']=encoded?'application/x-www-form-urlencoded':'application/json';
 const response=await upstream('https://app.fusionacademy.sk/api/'+p,{method:body?'POST':'GET',headers:h,body:body?(encoded?new URLSearchParams(body).toString():JSON.stringify(body)):undefined,signal:AbortSignal.timeout(10500),redirect:'error'},address);
 if(!response.ok)check(false,[409,412,429].includes(response.status)?response.status:response.status===400||response.status===404?(p==='first-class/book'?410:400):502);
 if(response.status===204)return;
 const data=await response.json();check(data.ok,502);return data
 }
 if(op==='revoke'){check(a);await call('idem/revoke',{vid:a.vid});return send(204)}
 if(op==='event'){
 check(a&&events.has(b.krok));const meta={};for(const k of ['city','pocet','volne','termin'])if(/^[\p{L}0-9 -]{1,40}$/u.test(b.meta?.[k]??''))meta[k]=String(b.meta[k]);
 check(/^[0-9a-f-]{36}$/.test(b.event_id||''));await call('funnel',{event_id:b.event_id,stranka:'/prva-hodina',krok:b.krok,meta:{...meta,skupina:'idemtancovat'}});return send(204)
 }
 if(op!=='schedule'){
 check(b.consent===true&&typeof b.name==='string'&&/^[\p{L}\p{M} .’'-]{2,70}$/u.test(b.name.trim())&&typeof b.email==='string'&&b.email.length<=120&&/^[a-z0-9_.+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(b.email)&&Object.values(Plan.cities).some(c=>c[0]===b.city));
 const digest=createHash('sha256').update(b.email.toLowerCase()).digest('hex');
 check(!progress.has(digest),409);lock=digest;progress.add(lock)
 }
 const cfg=await call('landing/config');
 check(cfg.idem_bridge===2&&typeof cfg.prvy_tyzden==='boolean'&&(!cfg.prvy_tyzden||(['bez_karty','karta'].includes(cfg.variant)&&+cfg.trial_days>0&&Number(cfg.trial_price)>0)),503);
 if(op==='lead'){
 check(+b.ms>=2000&&Number.isFinite(+b.ms));
 await call('public/web-lead',{name:b.name,email:b.email,city:b.city,note:'Idem tancovať – záujem o iný termín hodiny Zumba®',website:'',consent:'1',ms:b.ms,page:origin,utm:a?.utm_campaign||''},true);
 return send(200,{ok:true})
 }
 ab=cfg.variant;

 const schedule=await call('first-class/schedule');
 const items=schedule.items.filter(s=>Plan.allowed(s,cfg)).map(({class_id,name,city,address,date,time_start,time_end,trainer,full})=>({class_id,name,city,address,date,time_start,time_end,trainer,full}));
 if(op==='schedule')return send(200,{ok:true,offer_id:ticket(ab),prvy_tyzden:cfg.prvy_tyzden,variant:ab,trial_days:cfg.trial_days,trial_price:cfg.trial_price,items});
 check(validOffer(b.offer_id,b.variant)&&ab===b.variant&&b.days===cfg.trial_days&&b.price===cfg.trial_price,412);
 const item=items.find(s=>!s.full&&s.class_id===b.class_id&&s.date===b.booking_date&&s.city===b.city&&s.address===b.address&&s.time_start===b.time&&s.trainer===b.trainer);
 check(item,410);
 const ids=a?{...a,event_id_registration:randomUUID(),event_id_schedule:randomUUID(),event_id_lead:randomUUID()}:{};
 const r=await call('first-class/book',{name:b.name.trim(),kontakt:b.email.toLowerCase(),ref:/^[a-zA-Z0-9_-]{1,32}$/.test(b.ref||'')?b.ref:'',class_id:item.class_id,booking_date:item.date,attribution:ids,idem_trainer:item.trainer,idem_variant:ab,idem_days:cfg.trial_days,idem_price:cfg.trial_price});
 return send(200,{ok:true,active:!!r.skuska?.ends_at,next:['trial','login','done'].includes(r.next)?r.next:'login'})
 }catch(err){send(err.status||502,{ok:false})}finally{if(lock)progress.delete(lock)}
 })
}
;
