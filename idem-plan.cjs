'use strict';
const Plan=(()=>{
const cities={
 detva:['Detva','Fusion Academy','Záhradná 7',[[5,'19:00'],[0,'19:00']],'v Detve'],
 zvolen:['Zvolen','Fitko Gymkova','M. R. Štefánika 805',[[1,'19:00'],[3,'17:00']],'vo Zvolene'],
 'banska-bystrica':['Banská Bystrica','R2N Business centrum','Sládkovičova 29',[[1,'17:00'],[3,'19:00']],'v Banskej Bystrici'],
 brezno:['Brezno','Fitko LÉGIA','Fraňa Kráľa 1/A',[[2,'19:00'],[4,'19:00']],'v Brezne']
};
const days=['Nedeľa','Pondelok','Utorok','Streda','Štvrtok','Piatok','Sobota'];
const zone='Europe/Bratislava';
function now(d=new Date()){
 const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
function utc(stamp){
 const target=Date.parse(stamp+'Z'), guess=target-36e5;
 return guess+target-Date.parse(now(new Date(guess))+'Z');
}
function allowed(s,cfg,time=Date.now()){
 if(!s||!/^Zumba®?$/i.test(s.name)||typeof s.full!=='boolean'||!s.class_id||!/^\d{4}-\d\d-\d\d$/.test(s.date)||!/^\d\d:\d\d$/.test(s.time_start)||!Object.values(cities).some(c=>c[0]===s.city))return false;
 const start=utc(s.date+'T'+s.time_start);
 return start>time&&(!cfg.prvy_tyzden||start<time+cfg.trial_days*864e5);
}
function label(s){const d=new Date(s.date+'T12:00Z');return days[d.getUTCDay()]+' '+d.getUTCDate()+'. '+(d.getUTCMonth()+1)+'.'}
return {cities,days,now,utc,allowed,label};
})();
if(typeof module!=='undefined')module.exports=Plan;
