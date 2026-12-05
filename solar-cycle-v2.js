(function(){
"use strict";
const $=id=>document.getElementById(id);
const real=$("solar-real"), model=$("q-scene"), slider=$("solar-range"), play=$("solar-play"), photo=$("solar-scene-image");
const night=$("solar-night-image"), picture=$("solar-picture"), graphEl=$("solar-graph");
const names={casa:["Casa residencial","escena-casa.svg","Casa con paneles solares en el techo y entorno residencial","escena-casa-noche.svg"],negocio:["Negocio","escena-negocio.svg","Negocio con módulos solares en el techo","escena-negocio-noche.svg"],aula:["Escuela","escena-escuela.svg","Escuela con salones, patio, cancha y paneles solares en los techos","escena-escuela-noche.svg"]};
let result=null,kind="casa",time=12,timer=null,scale=0,topicIndex=-1,firstPlay=true,wasQuote=false;
const smooth=(a,b,t)=>{const x=clamp((t-a)/(b-a),0,1);return x*x*(3-2*x)};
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
function phase(t){return t<5.25||t>=19.25?"Noche":t<7.5?"Amanecer":t<11?"Mañana":t<14?"Mediodía":t<17?"Tarde":"Atardecer";}
function num(n,d=1){return Number(n).toLocaleString("es-MX",{maximumFractionDigits:d});}
function update(){
 let mins=Math.round(time*60);const hh=String(Math.floor(mins/60)).padStart(2,"0"),mm=String(mins%60).padStart(2,"0");
 $("solar-time").textContent=hh+":"+mm;$("solar-photo-time").textContent=hh+":"+mm; slider.value=time;slider.setAttribute("aria-valuetext",hh+":"+mm);
 graphEl.setAttribute("aria-valuenow",time.toFixed(2));graphEl.setAttribute("aria-valuetext",hh+":"+mm);
 const moment=phase(time);$("solar-phase").textContent=moment+" · hora simulada";$("solar-photo-phase").textContent=moment;
 document.querySelectorAll("[data-solartime]").forEach(b=>b.setAttribute("aria-pressed",String(Math.abs(Number(b.dataset.solartime)-time)<.042)));
 const daytime=smooth(4.75,7.65,time)*(1-smooth(16.85,19.30,time));
 const nightBlend=1-daytime,ready=night.complete&&night.naturalWidth>0;
 const twilight=clamp(1-Math.min(Math.abs(time-6),Math.abs(time-18))/3,0,1);
 // Blend a photographic night scene; never darken it with a black overlay.
 night.style.opacity=ready?nightBlend.toFixed(3):"0";
 photo.style.filter="brightness("+(.64+.36*daytime).toFixed(3)+") saturate("+(.72+.28*daytime).toFixed(3)+") sepia("+(.21*twilight).toFixed(3)+")";
 $("solar-grade").style.background=ready?"transparent":"rgba(25,53,115,"+(.17*nightBlend).toFixed(3)+")";
 $("solar-light").style.opacity=(twilight*.23*daytime).toFixed(3);
 $("solar-light").style.setProperty("--light-x",time<12?"8%":"92%");
 const isNight=time<=6||time>=18;
 $("solar-statusline").classList.toggle("is-night",isNight);
 $("solar-state-note").textContent=isNight?"Sin radiación solar en este modelo, no hay generación fotovoltaica. Si se requiere energía, debe provenir de la red o de un almacenamiento disponible.":moment==="Mediodía"?"En las horas centrales se concentra la mayor irradiancia de este día idealizado. Observa cómo aumenta la potencia del sistema.":"La energía sigue acumulándose mientras hay irradiancia. Mueve el marcador para comparar cómo varía la potencia.";
 const fraction=sunFraction(time,scale);
 const x=28+322*time/24,y=86-72*fraction;
 $("solar-marker").setAttribute("d","M"+x+" 14V86");
 $("solar-dot").setAttribute("cx",x);$("solar-dot").setAttribute("cy",y);
 $("solar-irr").textContent=result?num(1000*fraction,0)+" W/m²":"—";
 $("solar-power").textContent=result?num(result.power*.78*fraction,2)+" kW":"—";
 $("solar-energy").textContent=result?num(result.power*.78*integrated(time,scale),2)+" kWh":"—";
 if(!result)$("solar-explanation").firstChild.textContent="Revisa los datos del cotizador para ver la curva de generación. ";
 if(result){$("solar-explanation").firstChild.textContent="Día idealizado (6–18 h): "+num(result.hsp,1)+" horas solares pico equivalen a "+num(result.hsp,1)+" kWh/m² de irradiación diaria. La energía diaria estimada es "+num(result.generation/30,2)+" kWh. No es una predicción meteorológica. ";}
}
function stop(){if(timer!==null){clearInterval(timer);timer=null;}play.textContent="▶ Reproducir día";play.setAttribute("aria-pressed","false");$("solar-fullplay").textContent="▶ Reproducir";}
function goto(t){time=clamp(t,0,24);update();}
function seek(t){firstPlay=false;stop();goto(t);}
function togglePlay(){
 if(timer!==null){stop();return;}
 if(firstPlay||time>=24){goto(0);firstPlay=false;}
 play.textContent="Ⅱ Pausar";play.setAttribute("aria-pressed","true");$("solar-fullplay").textContent="Ⅱ Pausar";
 timer=setInterval(()=>{goto(time+.10*Number($("solar-speed").value));if(time>=24)stop();},100);
}
play.addEventListener("click",togglePlay);
$("solar-fullplay").addEventListener("click",togglePlay);
$("solar-fullprev").addEventListener("click",()=>seek(time-1));
$("solar-fullnext").addEventListener("click",()=>seek(time+1));
$("solar-reset").addEventListener("click",()=>seek(0));
slider.addEventListener("input",()=>seek(Number(slider.value)));
document.querySelectorAll("[data-solartime]").forEach(b=>b.addEventListener("click",()=>seek(Number(b.dataset.solartime))));
graphEl.addEventListener("click",e=>{const p=graphEl.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const matrix=graphEl.getScreenCTM();if(matrix)seek(Math.round(clamp((p.matrixTransform(matrix.inverse()).x-28)/322*24,0,24)*12)/12);});
graphEl.addEventListener("keydown",e=>{if(["ArrowRight","ArrowLeft","Home","End"].includes(e.key)){e.preventDefault();seek(e.key==="Home"?0:e.key==="End"?24:time+(e.key==="ArrowRight"?.25:-.25));}});
night.addEventListener("load",update);night.addEventListener("error",update);
function changeMode(useReal){real.hidden=!useReal;model.hidden=useReal;$("solar-real-mode").setAttribute("aria-pressed",String(useReal));$("solar-model-mode").setAttribute("aria-pressed",String(!useReal));$("solar-expand").hidden=!useReal;}
function expandFallback(){picture.classList.add("is-expanded");document.body.classList.add("solar-lock");$("solar-close-expanded").focus();}
function closeExpanded(){if(document.fullscreenElement===picture)document.exitFullscreen();picture.classList.remove("is-expanded");document.body.classList.remove("solar-lock");$("solar-expand").focus();}
$("solar-expand").addEventListener("click",()=>{if(picture.requestFullscreen){try{const promise=picture.requestFullscreen();if(promise&&promise.catch)promise.catch(expandFallback);}catch(e){expandFallback();}}else expandFallback();});
$("solar-close-expanded").addEventListener("click",closeExpanded);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&picture.classList.contains("is-expanded"))closeExpanded();});
document.querySelectorAll("[data-solar-kind]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.solarKind===kind)return;const q=document.querySelector('[data-qkind="'+b.dataset.solarKind+'"]');if(q)q.click();}));
$("solar-toquote").addEventListener("click",()=>{$("q-form").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});$("q-form").focus({preventScroll:true});});
$("solar-helio").addEventListener("click",()=>{$("helioGuide").dataset.collapsed="false";$("helioToggle").setAttribute("aria-expanded","true");});

$("solar-real-mode").addEventListener("click",()=>changeMode(true));
$("solar-model-mode").addEventListener("click",()=>changeMode(false));
window.addEventListener("solar:quote",e=>{
 const d=e.detail;result=d.result;
 const next=names[d.kind]||names.casa;
 if(kind!==d.kind){kind=d.kind;photo.src="./"+next[1];photo.alt=next[2];night.src="./"+next[3];$("solar-place").textContent=next[0];}
 document.querySelectorAll("[data-solar-kind]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.solarKind===kind)));
 scale=result?normalize(result.hsp):0;graph();update();
});
function route(){
 const hash=location.hash||"#inicio", quote=hash==="#cotizador";
 document.body.classList.add("quote-routing-ready");
 document.body.classList.toggle("quote-view",quote);
 document.querySelectorAll('nav a[href="#cotizador"]').forEach(a=>{if(quote)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
 if(quote&&!wasQuote){$("helioGuide").dataset.collapsed="true";$("helioToggle").setAttribute("aria-expanded","false");}
 wasQuote=quote;
 if(!quote){stop();if(picture.classList.contains("is-expanded"))closeExpanded();}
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