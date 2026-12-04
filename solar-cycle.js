(function(){
"use strict";
const $=id=>document.getElementById(id);
const real=$("solar-real"), model=$("q-scene"), slider=$("solar-range"), play=$("solar-play"), photo=$("solar-scene-image");
const names={casa:["Casa residencial","escena-casa.svg","Casa con paneles solares en el techo y entorno residencial"],negocio:["Negocio","escena-negocio.svg","Negocio con módulos solares en el techo"],aula:["Escuela","escena-escuela.svg","Escuela con salones, patio, cancha y paneles solares en los techos"]};
let result=null, kind="casa", time=12, timer=null, scale=0, topicIndex=-1;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const shape=t=>t<=6||t>=18?0:Math.sin(Math.PI*(t-6)/12);
const sunFraction=(t,m)=>clamp(m*shape(t),0,1);
function integrated(t,m){
  t=clamp(t,0,24);
  const n=Math.max(1,Math.ceil(t*12)),h=t/n;
  let sum=(sunFraction(0,m)+sunFraction(t,m))/2;
  for(let i=1;i<n;i++)sum+=sunFraction(i*h,m);
  return sum*h;
}
function normalize(hsp){
 let lo=0,hi=8;
 for(let i=0;i<25;i++){const mid=(lo+hi)/2;if(integrated(24,mid)<hsp)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
function graph(){
 let coords=[];
 for(let i=0;i<=288;i++){const h=i/12;coords.push((28+322*h/24).toFixed(2)+" "+(86-72*sunFraction(h,scale)).toFixed(2));}
 $("solar-line").setAttribute("d","M"+coords.join(" L"));
 $("solar-area").setAttribute("d","M28 86 L"+coords.join(" L")+" L350 86 Z");
}
function phase(t){return t<5.5||t>=19.5?"Noche":t<7.5?"Amanecer":t<11?"Mañana":t<14?"Mediodía":t<17?"Tarde":"Atardecer";}
function num(n,d=1){return Number(n).toLocaleString("es-MX",{maximumFractionDigits:d});}
function update(){
 let mins=Math.round(time*60);const hh=String(Math.floor(mins/60)).padStart(2,"0"),mm=String(mins%60).padStart(2,"0");
 $("solar-time").textContent=hh+":"+mm; slider.value=time;slider.setAttribute("aria-valuetext",hh+":"+mm);
 const moment=phase(time);$("solar-phase").textContent=moment+" · hora simulada";$("solar-photo-phase").textContent=moment;
 const daylight=clamp((Math.sin(Math.PI*(time-5.2)/13.6)+.08),0,1);
 const twilight=clamp(1-Math.min(Math.abs(time-6),Math.abs(time-18))/2.8,0,1);
 const darkness=1-daylight;
 photo.style.filter="brightness("+(.25+.75*daylight).toFixed(3)+") saturate("+(.73+.27*daylight).toFixed(3)+") sepia("+(.30*twilight).toFixed(3)+")";
 $("solar-grade").style.background="rgba(25,53,115,"+(.65*darkness).toFixed(3)+")";
 $("solar-light").style.opacity=(twilight*(.52+.18*daylight)).toFixed(3);
 $("solar-light").style.setProperty("--light-x",time<12?"8%":"92%");
 const fraction=sunFraction(time,scale);
 const x=28+322*time/24,y=86-72*fraction;
 $("solar-marker").setAttribute("d","M"+x+" 14V86");
 $("solar-dot").setAttribute("cx",x);$("solar-dot").setAttribute("cy",y);
 $("solar-irr").textContent=result?num(1000*fraction,0)+" W/m²":"—";
 $("solar-power").textContent=result?num(result.power*.78*fraction,2)+" kW":"—";
 $("solar-energy").textContent=result?num(result.power*.78*integrated(time,scale),2)+" kWh":"—";
 if(result){$("solar-explanation").firstChild.textContent="Día idealizado (6–18 h): "+num(result.hsp,1)+" horas solares pico equivalen a "+num(result.hsp,1)+" kWh/m² de irradiación diaria. La energía diaria estimada es "+num(result.generation/30,2)+" kWh. No es una predicción meteorológica. ";}
}
function stop(){if(timer!==null){clearInterval(timer);timer=null;}play.textContent="▶ Reproducir día";play.setAttribute("aria-pressed","false");}
function goto(t){time=clamp(t,0,24);update();}
play.addEventListener("click",()=>{
 if(timer!==null){stop();return;}
 if(time===12||time>=24)goto(0);
 play.textContent="Ⅱ Pausar";play.setAttribute("aria-pressed","true");
 timer=setInterval(()=>{goto(time+.10);if(time>=24)stop();},100);
});
slider.addEventListener("input",()=>{stop();goto(Number(slider.value));});
document.querySelectorAll("[data-solartime]").forEach(b=>b.addEventListener("click",()=>{stop();goto(Number(b.dataset.solartime));}));
function changeMode(useReal){real.hidden=!useReal;model.hidden=useReal;$("solar-real-mode").setAttribute("aria-pressed",String(useReal));$("solar-model-mode").setAttribute("aria-pressed",String(!useReal));}
$("solar-real-mode").addEventListener("click",()=>changeMode(true));
$("solar-model-mode").addEventListener("click",()=>changeMode(false));
window.addEventListener("solar:quote",e=>{
 const d=e.detail;result=d.result;
 const next=names[d.kind]||names.casa;
 if(kind!==d.kind){kind=d.kind;photo.src="./"+next[1];photo.alt=next[2];$("solar-place").textContent=next[0];}
 scale=result?normalize(result.hsp):0;graph();update();
});
function route(){
 const hash=location.hash||"#inicio", quote=hash==="#cotizador";
 document.body.classList.add("quote-routing-ready");
 document.body.classList.toggle("quote-view",quote);
 document.querySelectorAll('nav a[href="#cotizador"]').forEach(a=>{if(quote)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
 if(!quote)stop();
 requestAnimationFrame(()=>{let dest=document.getElementById(hash.slice(1));if(dest&&location.hash)dest.scrollIntoView({behavior:"instant",block:"start"});});
}
window.addEventListener("hashchange",route);
route();
const doe="https://www.energy.gov/cmei/systems/";
const facts=[
 ["Ciencia solar","Las celdas fotovoltaicas convierten la luz en electricidad gracias a un material semiconductor. Prueba el laboratorio para ver el efecto de la irradiancia.",doe+"solar-photovoltaic-cell-basics"],
 ["Economía","Al generar parte de tu propia electricidad puedes disminuir la energía que compras. El ahorro depende de tu consumo, tarifa y condiciones de conexión.",doe+"homeowners-guide-solar"],
 ["Medio ambiente","La generación fotovoltaica evita emisiones directas durante su operación. Al desplazar generación fósil, puede reducir las emisiones del sistema eléctrico.",doe+"articles/path-sunshot-environmental-benefits-solar"],
 ["Salud ambiental","Una red con menos generación fósil puede reducir contaminantes atmosféricos y favorecer el aire limpio. Es un beneficio indirecto y colectivo.",doe+"articles/environmental-and-public-health-benefits-achieving-high-penetration-solar"],
 ["Impacto social","La instalación, operación y fabricación de sistemas solares crean oportunidades de empleo. IRENA estimó 7.2 millones de empleos fotovoltaicos mundiales en 2024.","https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2026/Jan/IRENA_SOC_RE_and_jobs_2026.pdf#page=20"],
 ["Energía por la noche","Sin irradiancia, los paneles no producen electricidad. Un sistema puede usar la red o almacenamiento si está diseñado para ello.",doe+"solar-photovoltaic-system-design-basics"],
 ["Horas solares pico","No representan el número de horas que dura el día: miden la energía solar diaria equivalente a una intensidad de 1,000 W/m².",doe+"solar-radiation-basics"],
 ["Escuela sostenible","Una instalación fotovoltaica puede convertir el techo en un recurso de aprendizaje: relaciona las mediciones eléctricas con la generación observada.",doe+"solar-photovoltaic-technology-basics"]
];
let lastManual=Date.now();
function fact(){
 topicIndex=(topicIndex+1)%facts.length;const f=facts[topicIndex];
 $("helioTopic").textContent=f[0];$("helioTip").textContent=f[1];$("helioSource").href=f[2];$("helioSource").hidden=false;
 lastManual=Date.now();
}
$("helioNext").addEventListener("click",fact);
window.addEventListener("helio:context",()=>{$("helioTopic").textContent="Tu guía solar";$("helioSource").hidden=true;lastManual=Date.now();});
setInterval(()=>{if(!document.hidden&&$("helioGuide").dataset.collapsed!=="true"&&Date.now()-lastManual>18000)fact();},2000);
document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
graph();update();
})();