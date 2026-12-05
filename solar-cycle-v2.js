(function(){
"use strict";
const $=id=>document.getElementById(id);
const real=$("solar-real"), model=$("q-scene"), slider=$("solar-range"), play=$("solar-play"), photo=$("solar-scene-image");
const night=$("solar-night-image"), picture=$("solar-picture"), graphEl=$("solar-graph");
const names={casa:["Casa residencial","antes-casa.webp","Casa residencial","antes-casa-noche.webp"],negocio:["Negocio","antes-negocio.webp","Negocio","antes-negocio-noche.webp"],aula:["Escuela","antes-escuela.webp","Escuela","antes-escuela-noche.webp"]};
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
// Coordinates are illustrative image-plane zones, inset from roof edges and objects.
const roof={
 casa:[
  {q:[[515,199],[998,214],[933,254],[470,233]],cols:5,rows:1},
  {q:[[565,176],[778,182],[778,209],[515,202]],cols:3,rows:1}
 ],
 negocio:[
  {q:[[443,203],[1053,220],[1009,272],[371,240]],cols:7,rows:1},
  {q:[[602,180],[783,184],[782,207],[490,205]],cols:3,rows:1},
  {q:[[906,193],[1044,197],[1044,217],[900,213]],cols:2,rows:1}
 ],
 aula:[
  {q:[[92,255],[720,219],[700,240],[126,279]],cols:9,rows:1},
  {q:[[80,231],[735,195],[720,219],[92,255]],cols:9,rows:1},
  {q:[[1011,201],[1203,205],[1216,220],[1005,215]],cols:3,rows:1}
 ]
};
let stage="before",quoteStep=1,lastStep=1,drawKey="";
const svgns="http://www.w3.org/2000/svg";
const cash=n=>Number(n).toLocaleString("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2});
const out=(id,value)=>{$(id).textContent=value};
function nodeActive(id,active){$(id).dataset.active=String(active)}
function svgElement(tag,attrs){const el=document.createElementNS(svgns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));return el;}
function point(q,u,v){return [(q[0][0]*(1-u)+q[1][0]*u)*(1-v)+(q[3][0]*(1-u)+q[2][0]*u)*v,(q[0][1]*(1-u)+q[1][1]*u)*(1-v)+(q[3][1]*(1-u)+q[2][1]*u)*v];}
function drawRoof(){
 const key=kind+"/"+stage+"/"+(result?result.count:0);
 if(key===drawKey)return;drawKey=key;
 const g=$("st-panel-group");g.replaceChildren();const count=stage==="after"&&result?result.count:0;let drawn=0;
 (roof[kind]||roof.casa).forEach((region,ri)=>{
  if(drawn>=count)return;
  const {q,cols,rows}=region;
  const clip=svgElement("clipPath",{id:"st-roof-clip-"+ri});
  clip.append(svgElement("polygon",{points:q.map(a=>a.join(",")).join(" ")}));
  g.append(clip);
  const group=svgElement("g",{"clip-path":"url(#st-roof-clip-"+ri+")"});
  g.append(group);
  // Place the photorealistic transparent image (module, frame and supports)
  // inside a conservative roof cell, matching its projected depth and orientation.
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   if(drawn>=count)continue;
   const u=(i+.5)/cols,v=(j+.5)/rows,center=point(q,u,v);
   const left=point(q,i/cols,v),right=point(q,(i+1)/cols,v);
   const top=point(q,u,j/rows),bottom=point(q,u,(j+1)/rows);
   const wcell=Math.hypot(right[0]-left[0],right[1]-left[1]);
   const angle=Math.atan2(right[1]-left[1],right[0]-left[0]);
   const depth=Math.abs((bottom[1]-top[1])*Math.cos(angle)-(bottom[0]-top[0])*Math.sin(angle));
   const ratio=2.8125;
   const w=Math.min(wcell*.94,depth*.86*ratio),h=w/ratio;
   const tile=svgElement("g",{transform:"translate("+center.join(" ")+") rotate("+(angle*180/Math.PI-3)+")"});
   tile.append(svgElement("ellipse",{cx:"0",cy:(h*.31).toFixed(2),rx:(w*.42).toFixed(2),ry:(h*.17).toFixed(2),fill:"#142536","fill-opacity":".28"}));
   tile.append(svgElement("image",{href:"./modulo-fotovoltaico-real.webp",x:(-w/2).toFixed(2),y:(-h/2).toFixed(2),width:w.toFixed(2),height:h.toFixed(2),preserveAspectRatio:"xMidYMid meet"}));
   group.append(tile);drawn++;
  }
 });
 $("st-scene-badge").dataset.after=String(stage==="after");
 out("st-scene-text",stage==="before"?"ANTES · Sin paneles":count+" módulos en escenario"+(drawn<count?" · "+drawn+" visibles":""));
 ["q-impact-overlay","q-mobile-overlay"].forEach(id=>{
  const target=$(id);if(!target)return;
  target.replaceChildren();
  // Copy the exact roof geometry used by the main simulator, renaming clip ids.
  for(const node of g.children){
   const clone=node.cloneNode(true);
   if(clone.hasAttribute("id"))clone.setAttribute("id",id+"-"+clone.getAttribute("id"));
   if(clone.hasAttribute("clip-path"))clone.setAttribute("clip-path",clone.getAttribute("clip-path").replace("url(#","url(#"+id+"-"));
   target.append(clone);
  }
 });
 $("q-scene").dataset.stage=stage;
 photo.alt=names[kind][0]+(stage==="before"?" sin paneles solares":" con visualización del sistema solar propuesto");
}
function updateComparison(){
 const available=quoteStep>=3&&!!result; $("cotizador").dataset.proposalAvailable=String(available);
 $("st-after").disabled=!available;
 ["before","after"].forEach(s=>$("st-"+s).setAttribute("aria-pressed",String(stage===s)));
 if(!result){
  ["st-prev-cost","st-prev-energy","st-next-cost","st-next-energy"].forEach(id=>out(id,"—"));
  out("st-saving","Revisa los datos de la propuesta");$("st-saving-fill").style.width="0%";
 }else{
  out("st-prev-cost",cash(result.before));out("st-prev-energy",num(result.kwh,1)+" kWh/mes de red");
  out("st-next-cost",available?cash(result.after):"Por calcular");
  out("st-next-energy",available?num(result.remaining,1)+" kWh/mes de red":"Avanza al paso 3");
  out("st-saving",available?cash(result.savings)+" / mes · "+num(100*result.covered/result.kwh,1)+"% menos energía de red":"Captura tu consumo para comenzar");
  $("st-saving-fill").style.width=available?100*Math.min(1,result.covered/result.kwh)+"%":"0%";
 }
 out("st-guide",quoteStep<3?"Comienza con tu propiedad actual: toda la energía proviene de la red. Al elegir tu propuesta se desbloquea «Después».":stage==="before"?"Estás viendo la situación actual, sin modificar tu consumo. Alterna a «Después» para visualizar los paneles y el funcionamiento de tu propuesta.":"Así funcionaría tu propuesta en el escenario simulado. Mueve el reloj: observa los flujos de energía y compara el recibo.");
 drawRoof();
 document.querySelectorAll("[data-preview-stage]").forEach(button=>{
  const mode=button.dataset.previewStage;
  button.disabled=mode==="after"&&!available;
  button.setAttribute("aria-pressed",String(mode===stage));
 });
 const caption=stage==="before"?"ANTES · Sin paneles":(result&&result.count?("DESPUÉS · "+result.count+" módulos propuestos"):"DESPUÉS · Sin módulos");
 ["q-impact-stage","q-mobile-stage"].forEach(id=>{if($(id))out(id,caption)});
 ["q-impact-picture","q-mobile-picture"].forEach(id=>{if($(id))$(id).alt=names[kind][0]+(stage==="before"?" antes de instalar paneles":" con escenario solar ilustrativo");});
 if($("q-impact-preview-note"))out("q-impact-preview-note",available?"Cambia entre antes y después sin perder el paso actual. Imagen ilustrativa.":"La vista de tu inmueble se mantiene mientras capturas tus datos.");
}
function chooseStage(s){if(s==="after"&&$("st-after").disabled)return;stage=s;updateComparison();update();}
$("st-before").addEventListener("click",()=>chooseStage("before"));$("st-after").addEventListener("click",()=>chooseStage("after"));
document.querySelectorAll("[data-preview-stage]").forEach(button=>button.addEventListener("click",()=>chooseStage(button.dataset.previewStage)));
// Educational energy overlay anchored to each architectural picture. These points
// are image-plane illustration coordinates, never a cable route or installation layout.
const siteMap={
 casa:{solar:[700,142],convert:[940,378],use:[626,456],grid:[204,530],battery:[1080,563],equip:[890,472,112,76]},
 negocio:{solar:[752,157],convert:[354,330],use:[745,425],grid:[1075,565],battery:[400,552],equip:[322,402,112,76]},
 aula:{solar:[415,165],convert:[350,346],use:[792,353],grid:[1080,565],battery:[663,480],equip:[423,379,92,63]}
};
let mapEnabled=true;
const mapToggle=$("st-map-toggle");
function setMapVisible(on){
 mapEnabled=on;$("st-site-map").toggleAttribute("hidden",!on);$("st-map-legend").hidden=!on;
 mapToggle.setAttribute("aria-pressed",String(on));mapToggle.textContent=on?"Ocultar flujo sobre el inmueble":"Mostrar flujo sobre el inmueble";
}
mapToggle.addEventListener("click",()=>setMapVisible(!mapEnabled));
function mapTag(key,at,visible,value,active){
 const tag=$("map-"+key);tag.setAttribute("transform","translate("+at.join(" ")+")");
 tag.toggleAttribute("hidden",!visible);tag.dataset.active=String(active);out("map-"+key+"-value",value);
}
function mapLine(id,coords,power){
 const el=$(id);el.setAttribute("d","M"+coords.map(v=>v.join(" ")).join(" L"));
 el.dataset.active=String(power>.0001);
}
function updateSiteMap({p,active,b,inv,pv,direct,grid,load,charge,discharge,daytime,kw}){
 const z=siteMap[kind]||siteMap.casa,hasSolar=!!(active&&result&&result.count),hasInv=!!(hasSolar&&inv),hasBattery=!!(hasSolar&&b);
 const equipment=$("map-equipment"),image=$("map-device-image"),clip=$("map-equip-cliprect"),[x,y,w,h]=z.equip;
 equipment.toggleAttribute("hidden",!hasInv);
 image.setAttribute("x",x);image.setAttribute("y",y);image.setAttribute("width",w);image.setAttribute("height",h);
 clip.setAttribute("x",x);clip.setAttribute("y",y);clip.setAttribute("width",hasBattery?w:w*.49);clip.setAttribute("height",h);
 equipment.style.filter="brightness("+(.58+.42*daytime).toFixed(2)+") drop-shadow(2px 3px 4px #12213799)";
 mapTag("pv",z.solar,hasSolar,kw(pv)+" CA eq.",pv>.0001);
 mapTag("converter",z.convert,hasInv,hasBattery?"Con almacenamiento":"Solar a CA",pv+discharge>.0001);
 mapTag("use",z.use,true,p?kw(load):"—",load>.0001);
 mapTag("grid",z.grid,true,p?kw(grid):"—",grid>.0001);
 mapTag("batt",z.battery,hasBattery,charge>.0001?"+"+kw(charge):discharge>.0001?"−"+kw(discharge):"En espera",charge+discharge>.0001);
 // Routes show direction of energy transfer, not physical conductor placement.
 mapLine("map-pv-route",[z.solar,z.convert],hasInv?pv:0);
 mapLine("map-direct-route",[z.convert,z.use],hasInv?direct:0);
 mapLine("map-grid-route",[z.grid,z.use],grid);
 mapLine("map-charge-route",[z.convert,z.battery],hasBattery?charge:0);
 mapLine("map-discharge-route",[z.battery,z.convert,z.use],hasBattery?discharge:0);
 out("map-direct-live",p?kw(direct):"—");out("map-grid-live",p?kw(grid):"—");
 out("map-battery-live",p?kw(charge+discharge):"—");
 out("map-battery-mode",!hasBattery?"Sin batería":charge>.0001?"Cargando":discharge>.0001?"Entregando":"En espera");
 $("st-equipment-view").hidden=!hasBattery;
 if(hasBattery){
  out("map-equipment-model",b.m.name+" · "+b.count+" módulo(s)");
  out("map-equipment-caption",num(b.nominal,2)+" kWh nominales. Inversor de red evaluado: "+inv.inv.name+". El escenario supone conversión adicional, no una conexión directa a ese inversor. Consulta la referencia documental en el paso de baterías.");
 }
}
function displayFlow(daytime){
 const p=result&&SolarScenario.at(result.scenario,time),active=stage==="after",b=active&&result&&result.storage,inv=active&&result&&result.electrical;
 const load=p?p.load:0,pv=active&&p?p.pv:0,direct=active&&p?p.direct:0,grid=p?(active?p.grid:p.load):0,charge=b&&p?p.charge:0,discharge=b&&p?p.discharge:0,excess=active&&p?p.excess:0;
 const kw=v=>num(Math.max(0,v),2)+" kW",kwh=v=>num(Math.max(0,v),2)+" kWh";
 updateSiteMap({p,active,b,inv,pv,direct,grid,load,charge,discharge,daytime,kw});
 const total=direct+discharge+grid;const pct=(v)=>total>0?Math.max(0,100*v/total):0;
 ["solar","storage","grid"].forEach((key,i)=>{$("q-mix-"+key).style.width=pct([direct,discharge,grid][i])+"%"});
 out("q-mix-sol-text",num(pct(direct),1)+"%");out("q-mix-bat-text",num(pct(discharge),1)+"%");out("q-mix-grid-text",num(pct(grid),1)+"%");
 out("q-mix-moment",$("solar-time").textContent+" · hora simulada");
 out("q-mix-tip",!p?"Captura tus datos para conocer el origen de la energía.":!active?"Antes, toda la electricidad se compra a la red.":total===0?"En esta hora no hay consumo en el modelo.":discharge>0?"Parte del consumo se cubre con energía que el modelo guardó antes.":direct>0?"Una parte de la demanda se abastece directamente del sol; la red complementa si hace falta.":"Sin generación solar útil o energía almacenada, la red cubre la demanda.");

 $("st-panel-overlay").style.filter="brightness("+(.64+.36*daytime).toFixed(3)+") saturate("+(.78+.22*daytime).toFixed(3)+")";
 out("st-flow-mode",stage==="before"?"Antes · red":b?"Después · almacenamiento virtual":inv&&inv.failures?"Después · inversor no validado":"Después · solar + red");
 out("st-live-pv",p?kw(pv):"—");out("st-live-panels",active&&result?result.count+" · "+result.m.w+" W c/u":"Sin módulos");
 out("st-live-inv",inv?inv.inv.name.replace("Growatt ",""):"Sin inversor");
 out("st-live-load",p?kw(load):"—");out("st-live-loadfrom",!active?"Red":direct>0&&discharge>0?"Sol + batería"+(grid>0?" + red":""):direct>0?"Sol"+(grid>0?" + red":""):discharge>0?"Batería"+(grid>0?" + red":""):grid>0?"Red":"Sin carga");
 out("st-live-grid",p?kw(grid):"—");out("st-live-gridlabel",grid>.0001?"Compra de energía":excess>.0001?"Excedente sin valor":"Sin compra en este intervalo");
 out("st-live-batt",b?(charge>.0001?"Cargando "+kw(charge):discharge>.0001?"Entregando "+kw(discharge):"En espera"):"Sin batería");
 out("st-live-battstate",b?b.count+" módulo(s) · "+num(b.nominal,2)+" kWh nominales":"No seleccionado");
 nodeActive("st-node-solar",pv>.0001);nodeActive("st-node-inverter",pv>.0001);nodeActive("st-node-load",load>.0001);nodeActive("st-node-grid",grid>.0001);nodeActive("st-node-batt",charge+discharge>.0001);
 $("st-soc-card").hidden=!b;
 if(b&&p){
  const socPct=100*(p.soc+(b.nominal-b.usable))/b.nominal;
  out("st-live-soc",num(socPct,1)+"%");$("st-soc-fill").style.width=Math.min(100,Math.max(0,socPct))+"%";
  const deliverable=Math.max(0,p.soc*SolarScenario.eta),minutes=Math.max(0,Math.round(deliverable/b.load*60)),whole=Math.floor(minutes/60),rest=minutes%60;
   const duration=(whole?num(whole,0)+" h":"")+(whole&&rest?" ":"")+(rest||!whole?num(rest,0)+" min":"");
   out("st-soc-detail",kwh(deliverable)+" útiles para los equipos · equivalen a "+duration+" de consumo constante de "+num(b.load*1000,0)+" W sin recarga. "+(b.load>result.scenario.chargeLimit?"El límite de potencia virtual no cubre toda esa carga. ":"")+"Conversión adicional por confirmar; no garantiza suministro en un apagón.");
 }
 out("st-day-use",p?kwh(p.accum.load):"—");out("st-day-grid",p?kwh(active?p.accum.grid:p.accum.load):"—");out("st-day-excess",p?kwh(active?p.accum.excess:0):"—");
 out("solar-power",p?kw(pv):"—");out("solar-energy",p?kwh(active?p.accum.pv:0):"—");
 if(!p){out("st-live-tip","Completa los datos para observar el recorrido.");return}
 let tip=!active?"Antes, el inmueble usa "+kw(load)+" de la red. La luz solar está disponible, pero no hay módulos que la transformen.":charge>.0001?"Los módulos convierten la luz en corriente continua. El inversor la convierte en CA: abastece las cargas y el excedente disponible alimenta el almacenamiento virtual.":discharge>.0001?"La energía almacenada cubre "+kw(discharge)+" de tu demanda. Si no alcanza, la red complementa el consumo.":pv>.0001?"La energía generada se convierte en CA. "+(grid>.0001?"La red aporta la diferencia que el sol no alcanza a cubrir.":"En este intervalo el sol cubre la demanda; los excedentes no se valoran."): "Sin irradiancia no hay generación solar. "+(b?"La batería no tiene energía útil disponible en este intervalo o no hay demanda; la red complementa.":"El consumo se abastece desde la red.");
 if(inv&&inv.failures)tip+=" Los filtros nominales del inversor no se cumplen; escena sólo ilustrativa.";
 out("st-live-tip",tip);
 if(b&&p&&charge<.0001&&discharge<.0001&&p.soc>.0001&&load<.0001)out("st-live-tip","La batería conserva energía útil; no hay consumo que cubrir en este intervalo.");
 out("solar-state-note",stage==="before"?"Sin paneles, no hay generación fotovoltaica aunque exista irradiancia.":time<=6||time>=18?"No hay generación por el sol en este momento; observa la red y el almacenamiento.":"Mueve el reloj para comparar la potencia solar y la demanda. La potencia CA se limita al inversor seleccionado.");
 $("solar-explanation").firstChild.textContent=stage==="before"?"Día idealizado: el sol aporta irradiancia, pero sin paneles la producción es 0. ":"Generación CA media diaria del escenario: "+num(result.scenario.tot.generation/30,2)+" kWh. Día idealizado; no es una predicción meteorológica. ";
}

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
 displayFlow(daytime);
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
$("q-guided-scene").addEventListener("toggle",()=>{if(!$("q-guided-scene").open)stop();});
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
 const d=e.detail;result=d.result;quoteStep=d.step||1;
 if(quoteStep<3)stage="before";else if(quoteStep===4&&lastStep!==4&&result)stage="after";
 if(!result)stage="before";lastStep=quoteStep;
 const next=names[d.kind]||names.casa;
 if(kind!==d.kind){kind=d.kind;stage="before";photo.src="./"+next[1];photo.alt=next[2];night.src="./"+next[3];$("solar-place").textContent=next[0];}
 document.querySelectorAll("[data-solar-kind]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.solarKind===kind)));
 scale=result?result.scenario.scale:0;graph();updateComparison();update();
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
graph();updateComparison();update();
})();