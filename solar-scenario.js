/* Modelo energético educativo; no es diseño de instalación. */
(function(root){
"use strict";
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const shape=t=>t<=6||t>=18?0:Math.sin(Math.PI*(t-6)/12);
const fraction=(t,m)=>clamp(m*shape(t),0,1);
function integral(t,m){
 t=clamp(t,0,24);let n=Math.max(1,Math.ceil(t*12)),h=t/n,sum=(fraction(0,m)+fraction(t,m))/2;
 for(let i=1;i<n;i++)sum+=fraction(i*h,m);return sum*h;
}
function normalize(hsp){let lo=0,hi=8;for(let i=0;i<30;i++){let mid=(lo+hi)/2;if(integral(24,mid)<hsp)lo=mid;else hi=mid;}return (lo+hi)/2;}
const profiles={
 casa:[.45,.38,.35,.34,.36,.50,1.20,1.45,1.10,.75,.70,.76,.9,.95,1,1.03,1.10,1.38,1.65,1.9,1.75,1.4,1.02,.63],
 negocio:[.15,.12,.12,.12,.12,.16,.3,.7,1.3,1.65,1.72,1.8,1.85,1.9,1.85,1.8,1.72,1.5,1.05,.7,.4,.28,.22,.18],
 aula:[.04,.04,.04,.04,.04,.05,.2,1.05,1.7,2,2.08,1.85,1.9,1.8,1.35,.72,.38,.15,.08,.06,.05,.04,.04,.04]
};
const batteries=[
 {id:"alp",name:"Growatt ALP 5.0L-E2-US",sku:"ALP5.0LE2US",kwh:5.12,v:51.2,ah:100,dod:.90,price:1825,url:"https://betaweb.syscom.mx/products/252510",spec:"https://latam.growatt.com/products/alp-lv-us-bater%C3%ADa",note:"DoD de ficha: 90%."},
 {id:"ritar",name:"EPCOM Power Line by RITAR RES20010K",sku:"RES20010K",kwh:10.24,v:51.2,ah:200,dod:.90,price:2538.14,url:"https://betaweb.syscom.mx/products/219713",spec:"https://betaweb.syscom.mx/products/219713",note:"DoD de simulación: 90% (supuesto conservador; capacidad de placa 10.24 kWh). El proveedor indica que no soporta conexión en serie."}
];
const eta=.95;
function bank(id,load,hours){
 if(id==="none")return null;
 let m=batteries.find(x=>x.id===id);if(!m||!Number.isFinite(load)||!Number.isFinite(hours)||load<=0||hours<=0)return null;
 const target=load*hours;
 const requested=Math.ceil(target/(m.kwh*m.dod*eta));
 // Límite exclusivo de la simulación, no límite eléctrico de fabricante.
 const count=Math.min(20,Math.max(1,requested)),nominal=count*m.kwh,usable=nominal*m.dod;
 return {m,load,hours,target,count,requested,nominal,usable,delivery:usable*eta,autonomy:usable*eta/load,ah:m.ah*count,price:m.price*count,limited:requested>count};
}
function simulate(options){
 const {kind,kwh,power,hsp,inverterAC,share,storage}=options;
 const weights=profiles[kind]||profiles.casa, sum=weights.reduce((a,b)=>a+b,0);
 const scale=normalize(hsp),dt=.25,usable=storage?storage.usable:0;
 // Techo virtual de potencia para visualizar el flujo, NO una especificación ni conexión del equipo.
 const chargeLimit=storage?Math.min(inverterAC,storage.nominal*.5):0;
 let soc=0,tot={load:0,generation:0,grid:0,direct:0,charge:0,discharge:0,excess:0,loss:0,clipping:0,initial:0,final:0},day=[];
 for(let d=0;d<30;d++){
  for(let i=0;i<96;i++){
   let hour=(i+.5)*dt,load=(kwh/30)*weights[Math.floor(hour)]/sum*dt;
   let potential=power*.78*fraction(hour,scale)*dt,gen=Math.min(potential,inverterAC*dt);
   let available=gen*share/100,direct=Math.min(load,available),surplus=available-direct,deficit=load-direct;
   let charge=Math.min(surplus,Math.max(0,(usable-soc)/eta),chargeLimit*dt);
   // La salida solar y la descarga comparten el techo CA del escenario virtual.
   let discharge=Math.min(deficit,Math.max(0,soc*eta),chargeLimit*dt,Math.max(0,inverterAC*dt-direct));
   const start=soc;soc=clamp(soc+charge*eta-discharge/eta,0,usable);
   let grid=deficit-discharge,excess=Math.max(0,gen-direct-charge),loss=charge*(1-eta)+discharge*(1/eta-1);
   tot.load+=load;tot.generation+=gen;tot.grid+=grid;tot.direct+=direct;tot.charge+=charge;tot.discharge+=discharge;tot.excess+=excess;tot.loss+=loss;tot.clipping+=potential-gen;
   if(d===29)day.push({start:i*dt,end:(i+1)*dt,load:load/dt,pv:gen/dt,grid:grid/dt,direct:direct/dt,charge:charge/dt,discharge:discharge/dt,excess:excess/dt,socStart:start,socEnd:soc,irr:1000*fraction(hour,scale)});
  }
 }
 tot.final=soc;tot.offset=tot.direct+tot.discharge;
 return {day,tot,scale,chargeLimit,storage};
}
function at(s,t){
 if(!s||!s.day.length)return null;
 const i=Math.min(95,Math.max(0,Math.floor(t*4))),p=s.day[i],f=clamp((t-p.start)/.25,0,1);
 let accum={pv:0,grid:0,load:0,direct:0,discharge:0,excess:0};
 for(let j=0;j<i;j++)Object.keys(accum).forEach(k=>accum[k]+=s.day[j][k]*.25);
 Object.keys(accum).forEach(k=>accum[k]+=p[k]*.25*f);
 return Object.assign({},p,{soc:p.socStart+(p.socEnd-p.socStart)*f,accum});
}
root.SolarScenario={batteries,bank,simulate,at,fraction,normalize,eta,profiles};
})(typeof window!=="undefined"?window:globalThis);
