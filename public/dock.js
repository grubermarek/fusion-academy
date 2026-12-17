/**
 * Fusion Academy – vždy viditeľný spodný dock
 * Include: <script src="/dock.js"></script>
 * Rýchly prístup: Domov · Rezervovať · Komunita · Profil
 * (Natívny HTML/CSS/JS ekvivalent „tilted-dock" konceptu — bez React/framer.)
 */
(function(){
'use strict';
if (window.__faDock) return; window.__faDock = true;

// ── Téma (Klasik/Aurora) na KAŽDEJ stránke s dockom: aplikuj voľbu + zaisti aurora.css ──
try{
  if (localStorage.getItem('fa_theme')==='aurora') document.documentElement.dataset.theme='aurora';
  if (!document.querySelector('link[href="/aurora.css"]')){
    const l=document.createElement('link'); l.rel='stylesheet'; l.href='/aurora.css';
    document.head.appendChild(l);
  }
}catch(e){}
function faThemeToggle(){
  const aurora=document.documentElement.dataset.theme==='aurora';
  if(aurora){ delete document.documentElement.dataset.theme; try{localStorage.setItem('fa_theme','classic')}catch(e){} }
  else { document.documentElement.dataset.theme='aurora'; try{localStorage.setItem('fa_theme','aurora')}catch(e){} }
  const b=document.getElementById('fa-theme-btn');
  if(b) b.querySelector('.fa-dock-emj').textContent = aurora ? '✨' : '🖤';
}

const ICON = {
  home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  calendar:'<rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M3 9h18M8 2.5v4M16 2.5v4"/>',
  users:'<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c0-3.6 3-6 6.5-6s6.5 2.4 6.5 6"/><path d="M17 5.2a3.2 3.2 0 0 1 0 5.9M22 20c0-2.6-1.4-4.6-3.6-5.5"/>',
  user:'<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-3.9 3.3-6.5 7.5-6.5s7.5 2.6 7.5 6.5"/>',
  swap:'<path d="M7 4 3 8l4 4"/><path d="M3 8h13a4 4 0 0 1 4 4"/><path d="M17 20l4-4-4-4"/><path d="M21 16H8a4 4 0 0 1-4-4"/>',
  bag:'<path d="M6 7h12l1.2 13.2a1.6 1.6 0 0 1-1.6 1.8H6.4a1.6 1.6 0 0 1-1.6-1.8L6 7z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  help:'<path d="M4 12a8 8 0 0 1 16 0v5a2 2 0 0 1-2 2h-1v-6h3"/><path d="M4 12v5a2 2 0 0 0 2 2h1v-6H4"/>',
};
function svg(name){
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" width="24" height="24">${ICON[name]}</svg>`;
}

const DL={home:'Domov',book:'Rezervovať',shop:'Obchod',comm:'Komunita',prof:'Profil',help:'Podpora',role_client:'Osobný',role_admin:'Firemný',role_trainer:'Trénerský',role_assist:'Asistent'};
// Preklad z i18n, inak slovensky. Stránky bez /i18n-pages.js (profil, komunita, podpora…) majú FA_T,
// ale nie kľúče dock.* — FA_T vtedy vráti samotný kľúč a v menu svietilo „dock.home" (Marek 15. 9.).
const dt=k=>{ const s=window.FA_T?window.FA_T('dock.'+k):''; return (s && s!=='dock.'+k) ? s : DL[k]; };
const items = [
  { key:'home',  label:dt('home'),      icon:'home',     href:'/client-dashboard', match:['/client-dashboard','/dashboard'] },
  { key:'book',  label:dt('book'), icon:'calendar', href:'/client-dashboard#bookSection', match:['#book'] },
  { key:'shop',  label:dt('shop'),     icon:'bag',      href:'/obchod', match:['/obchod','/pricing','/shop'] },
  { key:'comm',  label:dt('comm'),   icon:'users',    href:'/community', match:['/community'] },
  { key:'prof',  label:dt('prof'),     icon:'user',     href:'/u/', match:['/u/'] },
  { key:'help',  label:dt('help'),    icon:'help',     href:'/support', match:['/support'] },
];

const css = `
#fa-dock{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:600;
  display:flex;gap:6px;padding:8px 10px;border-radius:26px;
  background:rgba(18,16,14,.82);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);
  border:1px solid rgba(201,162,76,.22);
  box-shadow:0 12px 34px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.05);
  font-family:'Manrope',system-ui,sans-serif;max-width:calc(100vw - 24px);}
#fa-dock a{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:2px;text-decoration:none;color:rgba(234,227,213,.6);
  width:56px;height:50px;border-radius:18px;transition:all .18s ease;}
#fa-dock a:hover{color:#EAE3D5;background:rgba(255,255,255,.06);transform:translateY(-2px);}
#fa-dock a.fa-dock-active{color:#C9A24C;background:rgba(201,162,76,.14);}
#fa-dock a svg{transition:transform .18s ease}
#fa-dock a:hover svg{transform:scale(1.12)}
#fa-dock .fa-dock-lbl{font-size:.6rem;font-weight:700;letter-spacing:.02em;opacity:0;max-height:0;transition:all .18s ease;}
#fa-dock a.fa-dock-active .fa-dock-lbl{opacity:1;max-height:14px;}
#fa-dock button.fa-dock-item{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:none;border:none;cursor:pointer;color:rgba(234,227,213,.6);width:56px;height:50px;border-radius:18px;transition:all .18s ease;font-family:'Manrope';}
#fa-dock button.fa-dock-item:hover{color:#EAE3D5;background:rgba(255,255,255,.06);transform:translateY(-2px);}
#fa-dock button.fa-dock-item svg{transition:transform .18s}
#fa-dock button.fa-dock-item:hover svg{transform:scale(1.12)}
#fa-dock .fa-dock-lbl-s{font-size:.6rem;font-weight:700;opacity:0;max-height:0;transition:all .18s}
#fa-dock button.fa-dock-item:hover .fa-dock-lbl-s{opacity:1;max-height:14px}
#fa-role-menu{position:fixed;left:50%;transform:translateX(-50%);z-index:601;background:rgba(22,20,17,.97);backdrop-filter:blur(16px);border:1px solid rgba(201,162,76,.35);border-radius:16px;padding:6px;box-shadow:0 14px 40px rgba(0,0,0,.6);min-width:210px;display:none;font-family:'Manrope';}
#fa-role-menu.on{display:block}
#fa-role-menu a{display:flex;align-items:center;gap:11px;padding:11px 14px;border-radius:11px;text-decoration:none;color:#EAE3D5;font-size:.9rem;transition:.14s}
#fa-role-menu a:hover{background:rgba(201,162,76,.14);color:#C9A24C}
#fa-role-menu a .rm-i{font-size:1.15rem}
#fa-role-menu a.cur{background:rgba(201,162,76,.1);color:#C9A24C}
#fa-role-menu .rm-hd{font-size:.66rem;text-transform:uppercase;letter-spacing:.1em;color:rgba(234,227,213,.4);padding:8px 14px 4px;font-weight:700}
@media(max-width:420px){#fa-dock a,#fa-dock button.fa-dock-item{width:50px}}
/* Uvoľni priestor, aby dock neprekrýval obsah stránky */
body.fa-has-dock{padding-bottom:86px;}
#fa-dock .fa-dock-emj{font-size:1.1rem;line-height:1;}
/* Aurora podoba docku */
html[data-theme="aurora"] #fa-dock{background:rgba(20,13,34,.82);border-color:rgba(255,255,255,.14);}
html[data-theme="aurora"] #fa-dock a.fa-dock-active{color:#E9B8FF;background:rgba(233,184,255,.12);}
html[data-theme="aurora"] #fa-role-menu{background:rgba(24,17,38,.97);border-color:rgba(255,255,255,.16);}
html[data-theme="aurora"] #fa-role-menu a:hover,html[data-theme="aurora"] #fa-role-menu a.cur{background:rgba(233,184,255,.12);color:#E9B8FF;}
`;

function currentKey(){
  const p = location.pathname;
  if (p==='/client-dashboard'&&location.hash==='#bookSection')return 'book';
  if (p==='/obchod'||p==='/pricing'||p==='/shop')return 'shop';
  if (p.startsWith('/u/')) return 'prof';
  if (p.startsWith('/community')) return 'comm';
  if (p.startsWith('/support')) return 'help';
  if (p.startsWith('/client-dashboard')||p.startsWith('/dashboard')) return 'home';
  return '';
}

async function build(){
  let me = null;
  try { me = await (await fetch('/api/me',{credentials:'include'})).json(); } catch(e){}
  const myId = me && me.id ? me.id : '';
  if (!myId) return; // neprihlásený → bez docku

  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const active = currentKey();
  const dock = document.createElement('nav'); dock.id = 'fa-dock'; dock.setAttribute('aria-label','Rýchla navigácia');

  // Dostupné role/dashboardy (prepínanie na jednom mieste)
  const roles = [{ key:'client', label:dt('role_client'), icon:'🏠', href:'/client-dashboard' }];
  const access=me.work_menus;
  if (access?.admin===true) roles.push({ key:'admin', label:dt('role_admin'), icon:'💼', href:'/admin' });
  if (access?.trainer===true) roles.push({ key:'trainer', label:dt('role_trainer'), icon:'📋', href:'/trainer' });
  const showSwitch = roles.length > 1;
  // Recheck identity and rights after a back/forward restore or return to an open mobile app.
  let refreshing=false;
  async function checkRoles(){
    if(refreshing||document.hidden)return;
    refreshing=true;
    try{
      const r=await fetch('/api/me',{credentials:'include',cache:'no-store'});
      if(!r.ok)return;
      const fresh=await r.json();
      if(fresh.id!==myId || fresh.work_menus?.admin!==access?.admin || fresh.work_menus?.trainer!==access?.trainer)location.reload();
    }catch{}finally{refreshing=false}
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)checkRoles()});
  document.addEventListener('visibilitychange',checkRoles);

  const navHtml = items.map(it=>{
    const href = it.key==='prof' ? ('/u/'+myId) : it.href;
    const isActive = it.key===active;
    return `<a href="${href}" class="${isActive?'fa-dock-active':''}" title="${it.label}" aria-label="${it.label}">
      ${svg(it.icon)}<span class="fa-dock-lbl">${it.label}</span></a>`;
  }).join('');
  const switchHtml = showSwitch ? `<button class="fa-dock-item" id="fa-switch" title="Prepnúť dashboard" aria-label="Prepnúť">${svg('swap')}<span class="fa-dock-lbl-s">Prepnúť</span></button>` : '';
  const isAurora = document.documentElement.dataset.theme==='aurora';
  const themeHtml = `<button class="fa-dock-item" id="fa-theme-btn" title="Vzhľad: Klasik / Aurora" aria-label="Prepnúť vzhľad"><span class="fa-dock-emj">${isAurora?'🖤':'✨'}</span><span class="fa-dock-lbl-s">Vzhľad</span></button>`;
  dock.innerHTML = navHtml + switchHtml + themeHtml;
  document.body.appendChild(dock);
  document.body.classList.add('fa-has-dock');
  document.getElementById('fa-theme-btn').addEventListener('click', faThemeToggle);

  // Badge otvorených support ticketov pre staff
  const isStaff = showSwitch;
  if (isStaff){
    fetch('/api/admin/support/tickets?status=open',{credentials:'include'}).then(r=>r.json()).then(d=>{
      const n = d && d.open_count || 0;
      if(!n) return;
      const help = [...dock.querySelectorAll('a')].find(a=>(a.getAttribute('href')||'')==='/support');
      if(help){ const b=document.createElement('span'); b.textContent=n>9?'9+':n;
        b.style.cssText='position:absolute;top:4px;right:8px;background:#e0577b;color:#fff;font-size:.58rem;font-weight:800;min-width:15px;height:15px;border-radius:8px;display:flex;align-items:center;justify-content:center;padding:0 3px';
        help.appendChild(b); }
    }).catch(()=>{});
  }

  if (showSwitch){
    const menu = document.createElement('div'); menu.id='fa-role-menu';
    const roleLabels={client:'Osobné menu',admin:'Admin',trainer:'Tréner'};
    const sk=!window.FA_I18N?.lang || window.FA_I18N.lang==='sk';
    menu.innerHTML = `<div class="rm-hd">Prepnúť menu</div>` + roles.map(r=>
      `<a href="${r.href}" data-role="${r.key}"><span class="rm-i" aria-hidden="true">${r.icon}</span> ${sk?roleLabels[r.key]:r.label+" dashboard"}</a>`).join('');
    document.body.appendChild(menu);
    const btn = document.getElementById('fa-switch');
    const place = ()=>{ const r=dock.getBoundingClientRect(); menu.style.bottom=(window.innerHeight-r.top+8)+'px'; };
    btn.addEventListener('click', e=>{ e.stopPropagation(); place(); menu.classList.toggle('on'); });
    document.addEventListener('click', e=>{ if(!menu.contains(e.target) && e.target!==btn) menu.classList.remove('on'); });
  }
  const script=document.createElement('script');script.src='/fa-guide.js';script.onload=()=>window.faGuide?.(me,dock);document.head.appendChild(script);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
else build();
})();
