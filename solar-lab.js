(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const section = $('simulador');
  const inputs = { G: $('irr'), A: $('ang'), T: $('temp'), S: $('shade') };
  const mppRatio = Math.pow(1 / 9, 1 / 8);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const number = (value, digits = 2) => value.toLocaleString('es-MX', { maximumFractionDigits: digits });
  const text = (id, value) => { $(id).textContent = value; };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let reference = null;
  let circuitClosed = true;
  let ratio = mppRatio;
  let trackingMaximum = true;
  let paused = reduce.matches;
  let visible = false;
  let frame = null;
  let modelNow;
  let guided = false;
  let prediction = null;
  let completed = false;

  function conditions() {
    return Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, Number(input.value)]));
  }

  function model(c) {
    const incidence = c.A >= 90 ? 0 : Math.cos(c.A * Math.PI / 180);
    const effective = c.G * incidence * (1 - c.S / 100);
    const Isc = Math.max(0, 4.2 * effective / 1000 * (1 + 0.0005 * (c.T - 25)));
    const Voc = Math.max(0, 22 * (1 - 0.0032 * (c.T - 25)) * Math.log1p(999 * effective / 1000) / Math.log(1000));
    const Vm = Voc * mppRatio;
    const Im = Isc * 8 / 9;
    return { ...c, incidence, effective, Isc, Voc, Vm, Im, P: Vm * Im };
  }

  function operating(m) {
    const fraction = circuitClosed ? ratio : 1;
    const V = m.Voc * fraction;
    const I = circuitClosed ? m.Isc * Math.max(0, 1 - Math.pow(fraction, 8)) : 0;
    return { V, I, P: V * I, fraction };
  }

  function describe(m) {
    return `${number(m.G, 0)} W/m² · ${m.A}° · ${m.T} °C · ${m.S}% de sombra`;
  }

  function contextualMessage(m, changed) {
    if (m.effective === 0) return '¡Observa los medidores! Con luz frontal efectiva cero, este modelo entrega 0 V, 0 A y 0 W. Prueba volver a iluminar la cara frontal.';
    if (!circuitClosed) return '¡El circuito está abierto! Puede existir voltaje entre los terminales, pero la corriente externa y la potencia entregada son cero.';
    const explanations = {
      G: 'La irradiancia indica cuánta potencia solar llega por m². En este modelo, al reducirla disminuye principalmente la corriente disponible. Mira la curva I–V.',
      A: '¡Prueba orientarlo de frente! A 0° se aprovecha toda la componente directa. A 60°, cos(60°) = 0.5 y la irradiancia efectiva se reduce a la mitad.',
      T: 'La celda convierte luz en electricidad. Al calentar el silicio, el voltaje suele disminuir y la corriente aumenta ligeramente. Aquí baja la potencia máxima.',
      S: 'La sombra reduce la luz que llega al semiconductor. Aquí la reducción es uniforme; una sombra localizada real puede afectar las celdas conectadas en serie de forma más compleja.'
    };
    return explanations[changed] || '¡El circuito está listo! Explora la curva para ver cómo cambian V e I juntos. La potencia entregada se obtiene multiplicando ambos valores.';
  }

  const process = {
    light: ['La celda recibe luz', 'La luz está formada por fotones. Parte de su energía puede ser absorbida por el semiconductor de la celda solar.'],
    cell: ['El efecto fotovoltaico ocurre en la celda', 'Los fotones absorbidos pueden generar pares electrón–hueco. El campo eléctrico interno de la unión p–n ayuda a separar estas cargas y los contactos permiten recogerlas.'],
    circuit: ['Un circuito permite entregar energía', 'Al conectar una carga y cerrar el circuito, puede circular corriente por el exterior. En el esquema se representa la corriente convencional desde el terminal positivo hacia el negativo a través de la carga.']
  };
  document.querySelectorAll('[data-process]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-process]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    const key = button.dataset.process;
    text('lab-process-title', process[key][0]);
    text('lab-process-text', process[key][1]);
    $('lab-cell').dataset.phase = key;
  }));

  const experiments = {
    angle: { key: 'A', target: 60, question: 'Si el panel pasa de 0° a 60°, ¿qué pasará con su potencia máxima?', setup: 'Conservaremos la irradiancia en 1,000 W/m², la celda a 25 °C y sombra de 0%.', metric: 'P', unit: 'W', explanation: 'A 60° se reduce a la mitad la componente directa de irradiancia. Disminuyen la corriente y la potencia máxima.' },
    light: { key: 'G', target: 500, question: 'Si la irradiancia pasa de 1,000 a 500 W/m², ¿qué pasará con Isc?', setup: 'Conservaremos el panel a 0°, la celda a 25 °C y sombra de 0%.', metric: 'Isc', unit: 'A', explanation: 'Con la mitad de irradiancia, la corriente de cortocircuito se reduce a la mitad en este modelo.' },
    temperature: { key: 'T', target: 65, question: 'Si la celda se calienta de 25 °C a 65 °C, ¿qué pasará con su potencia máxima?', setup: 'Conservaremos la irradiancia en 1,000 W/m², el panel a 0° y sombra de 0%.', metric: 'P', unit: 'W', explanation: 'El aumento de corriente es pequeño frente a la caída de voltaje. La potencia máxima disminuye en este módulo de silicio simulado.' },
    shadow: { key: 'S', target: 50, question: 'Si la sombra pasa de 0% a 50%, ¿qué pasará con su potencia máxima?', setup: 'Conservaremos la irradiancia en 1,000 W/m², el panel a 0° y la celda a 25 °C.', metric: 'P', unit: 'W', explanation: 'La reducción uniforme de luz disminuye la corriente y la potencia. Este modelo simplifica el comportamiento real de las sombras parciales.' }
  };

  function setConditions(values) {
    Object.entries(values).forEach(([key, value]) => { inputs[key].value = value; });
  }

  function startExperiment() {
    const experiment = experiments[$('lab-experiment').value];
    setConditions({ G: 1000, A: 0, T: 25, S: 0 });
    circuitClosed = true;
    trackingMaximum = true;
    ratio = mppRatio;
    prediction = null;
    completed = false;
    reference = model(conditions());
    text('lab-question', experiment.question);
    text('lab-experiment-setup', experiment.setup);
    text('lab-feedback', 'Elige una predicción y después prueba el cambio.');
    $('lab-run').disabled = true;
    document.querySelectorAll('[data-prediction]').forEach(button => {
      button.disabled = false;
      button.setAttribute('aria-pressed', 'false');
    });
    update();
    text('lab-explanation', '¡Primero imagina el resultado! Después comprobaremos tu idea cambiando una sola condición.');
  }

  function setMode(useGuide) {
    guided = useGuide;
    $('lab-lesson').hidden = !useGuide;
    $('lab-free').setAttribute('aria-pressed', String(!useGuide));
    $('lab-guided').setAttribute('aria-pressed', String(useGuide));
    if (useGuide) startExperiment();
  }
  $('lab-free').addEventListener('click', () => setMode(false));
  $('lab-guided').addEventListener('click', () => setMode(true));
  $('lab-experiment').addEventListener('change', startExperiment);
  $('lab-repeat').addEventListener('click', startExperiment);
  document.querySelectorAll('[data-prediction]').forEach(button => button.addEventListener('click', () => {
    prediction = button.dataset.prediction;
    document.querySelectorAll('[data-prediction]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    $('lab-run').disabled = false;
  }));
  $('lab-run').addEventListener('click', () => {
    if (!prediction || completed) return;
    const experiment = experiments[$('lab-experiment').value];
    inputs[experiment.key].value = experiment.target;
    const result = model(conditions());
    const before = reference[experiment.metric];
    const after = result[experiment.metric];
    const actual = after < before ? 'down' : after > before ? 'up' : 'same';
    completed = true;
    update(experiment.key);
    text('lab-feedback', `${prediction === actual ? '¡Tu predicción coincide!' : 'Ya comprobaste el resultado.'} De ${number(before)} ${experiment.unit} a ${number(after)} ${experiment.unit}. ${experiment.explanation}`);
    $('lab-run').disabled = true;
    document.querySelectorAll('[data-prediction]').forEach(button => { button.disabled = true; });
  });

  function manualChange(changed) {
    if (guided) setMode(false);
    update(changed);
  }
  Object.entries(inputs).forEach(([key, input]) => input.addEventListener('input', () => manualChange(key)));
  document.querySelectorAll('.preset').forEach(button => button.addEventListener('click', () => {
    setConditions({ A: button.dataset.a, S: button.dataset.s, G: button.dataset.i, T: button.dataset.t });
    manualChange();
  }));
  $('lab-reset').addEventListener('click', () => {
    setMode(false);
    reference = null;
    setConditions({ G: 1000, A: 0, T: 30, S: 0 });
    circuitClosed = true;
    ratio = mppRatio;
    trackingMaximum = true;
    update();
  });
  $('lab-switch').addEventListener('click', () => { circuitClosed = !circuitClosed; manualChange(); });
  $('lab-mpp').addEventListener('click', () => {
    circuitClosed = true;
    trackingMaximum = true;
    ratio = mppRatio;
    manualChange();
  });
  function selectRatio(value) {
    circuitClosed = true;
    trackingMaximum = false;
    ratio = clamp(value, 0, 1);
    manualChange();
  }
  $('lab-voltage').addEventListener('input', event => selectRatio(Number(event.target.value) / 100));
  $('lab-save').addEventListener('click', () => { reference = model(conditions()); setMode(false); update(); });
  $('lab-clear').addEventListener('click', () => { reference = null; setMode(false); update(); });

  const comparisonRows = [['Voc', 'Voltaje en circuito abierto', 'V'], ['Isc', 'Corriente de cortocircuito', 'A'], ['P', 'Potencia máxima', 'W']];
  function comparison(m) {
    const body = $('lab-comparison-body');
    body.replaceChildren();
    comparisonRows.forEach(([key, label, unit]) => {
      const row = document.createElement('tr');
      const delta = reference ? m[key] - reference[key] : null;
      const change = delta === null ? '—' : `${delta > 0 ? '+' : ''}${number(delta)} ${unit}`;
      const values = [label, reference ? `${number(reference[key])} ${unit}` : '—', `${number(m[key])} ${unit}`, change];
      values.forEach((value, index) => {
        const cell = document.createElement(index === 0 ? 'th' : 'td');
        if (index === 0) cell.scope = 'row';
        cell.textContent = value;
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    $('lab-clear').disabled = !reference;
    text('lab-reference-note', reference ? `Referencia guardada · ${describe(reference)}. Actual · ${describe(m)}.` : 'Guarda una condición y modifica un control para comparar los resultados.');
  }

  const chartBounds = new Map();
  function chart(canvas, kind, m, point) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const density = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.width * density);
    canvas.height = Math.round(box.height * density);
    const context = canvas.getContext('2d');
    context.setTransform(density, 0, 0, density, 0, 0);
    const left = 47, top = 28, bottom = 40, right = 18;
    const width = box.width - left - right, height = box.height - top - bottom;
    const maxV = Math.max(1, m.Voc, reference ? reference.Voc : 0);
    const maxY = Math.max(kind === 'iv' ? 0.2 : 1, (kind === 'iv' ? m.Isc : m.P) * 1.15, reference ? (kind === 'iv' ? reference.Isc : reference.P) * 1.15 : 0);
    chartBounds.set(canvas, { left, width, maxV });
    const x = voltage => left + width * voltage / maxV;
    const y = value => top + height * (1 - value / maxY);
    context.font = '12px Arial';
    context.fillStyle = '#b7c9da';
    context.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      context.strokeStyle = '#ffffff14';
      context.beginPath();context.moveTo(left, top + height * i / 4);context.lineTo(left + width, top + height * i / 4);context.stroke();
      context.textAlign = 'right';context.fillText(number(maxY * (1 - i / 4), 1), left - 8, top + height * i / 4 + 4);
      context.textAlign = 'center';context.fillText(number(maxV * i / 4, 1), left + width * i / 4, top + height + 19);
    }
    context.textAlign = 'left';context.fillText(kind === 'iv' ? 'Corriente (A)' : 'Potencia (W)', left, 17);
    context.textAlign = 'center';context.fillText('Voltaje (V)', left + width / 2, box.height - 5);
    function curve(data, dashed) {
      context.setLineDash(dashed ? [5, 5] : []);
      context.strokeStyle = dashed ? '#b7c9da' : kind === 'iv' ? '#60b9f5' : '#f5a623';
      context.lineWidth = 2.5;
      context.beginPath();
      for (let step = 0; step <= 150; step++) {
        const fraction = step / 150;
        const V = data.Voc * fraction;
        const I = data.Isc * (1 - Math.pow(fraction, 8));
        const Y = kind === 'iv' ? I : V * I;
        if (step === 0) context.moveTo(x(V), y(Y)); else context.lineTo(x(V), y(Y));
      }
      context.stroke();context.setLineDash([]);
    }
    if (reference) curve(reference, true);
    curve(m, false);
    context.fillStyle = '#f5a623';context.beginPath();context.arc(x(m.Vm), y(kind === 'iv' ? m.Im : m.P), 5, 0, Math.PI * 2);context.fill();
    context.strokeStyle = '#fff';context.lineWidth = 2;context.beginPath();context.arc(x(point.V), y(kind === 'iv' ? point.I : point.P), 7, 0, Math.PI * 2);context.stroke();
    canvas.setAttribute('aria-valuenow', number(point.fraction * 100).replace(',', ''));
    canvas.setAttribute('aria-valuetext', `${number(point.V)} voltios, ${number(point.I)} amperios, ${number(point.P)} vatios`);
  }
  ['iv', 'pv'].forEach(id => {
    const canvas = $(id);
    canvas.addEventListener('click', event => {
      const bounds = chartBounds.get(canvas);
      if (!bounds || modelNow.Voc === 0) return;
      const x = event.clientX - canvas.getBoundingClientRect().left;
      selectRatio((x - bounds.left) / bounds.width * bounds.maxV / modelNow.Voc);
    });
    canvas.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const current = circuitClosed ? ratio : 1;
      selectRatio(event.key === 'Home' ? 0 : event.key === 'End' ? 1 : current + (event.key === 'ArrowRight' ? 0.02 : -0.02));
    });
  });

  function rays(m) {
    $('rays').replaceChildren();
    for (let index = 0; index < 10; index++) {
      const ray = document.createElement('div');
      ray.className = 'ray';
      ray.style.transform = `rotate(${-26 + 52 * index / 9}deg) scaleY(${0.35 + 0.9 * m.incidence})`;
      ray.style.opacity = String(m.G / 1100 * 0.85);
      $('rays').appendChild(ray);
    }
    $('lab-stage').style.setProperty('--lab-sun', String(m.G / 1100));
    $('lab-cell').style.setProperty('--photon-opacity', String(clamp(m.effective / 1000, 0, 1)));
  }

  function update(changed) {
    const m = model(conditions());
    modelNow = m;
    if (trackingMaximum) ratio = mppRatio;
    const point = operating(m);
    text('irrVal', `${m.G} W/m²`);text('angVal', `${m.A}°`);text('tempVal', `${m.T} °C`);text('shadeVal', `${m.S}%`);
    text('voc', `${m.Voc.toFixed(2)} V`);text('isc', `${m.Isc.toFixed(2)} A`);text('pmax', `${m.P.toFixed(1)} W`);text('factor', `${Math.round(m.incidence * 100)}%`);
    text('oIrr', `${m.G} W/m²`);text('oState', m.effective === 0 ? 'Sin luz frontal' : 'Recibiendo luz');
    const panel = $('panel');
    panel.style.transform = `rotateX(${24 + m.A}deg) rotateZ(-4deg)`;
    panel.style.setProperty('--light', String(0.48 + 0.75 * m.effective / 1000));
    panel.style.setProperty('--shade', `${m.S}%`);
    document.querySelectorAll('.preset').forEach(button => {
      const active = +button.dataset.a === m.A && +button.dataset.s === m.S && +button.dataset.i === m.G && +button.dataset.t === m.T;
      button.classList.toggle('active', active);button.setAttribute('aria-pressed', String(active));
    });
    text('lab-explanation', contextualMessage(m, changed));
    text('meter', `${point.V.toFixed(2)} V`);text('lab-current', `${point.I.toFixed(2)} A`);text('lab-power', `${point.P.toFixed(2)} W`);
    text('lab-voltage-label', `${point.V.toFixed(2)} V`);
    $('lab-voltage').value = point.fraction * 100;
    $('lab-voltage').disabled = !circuitClosed;
    text('lab-equation', `P = V × I ≈ ${point.V.toFixed(2)} V × ${point.I.toFixed(2)} A ≈ ${point.P.toFixed(2)} W`);
    let note = 'La carga determina el punto de operación. Puedes explorar la relación entre V, I y P.';
    if (m.effective === 0) note = 'Con irradiancia frontal efectiva cero, todos los puntos entregan potencia cero.';
    else if (!circuitClosed || ratio === 1) note = 'Circuito abierto ideal · V = Voc, I = 0 y P = 0. Un voltaje alto por sí solo no implica potencia entregada.';
    else if (ratio === 0) note = 'Cortocircuito ideal simulado · V = 0, I = Isc y P = 0.';
    else if (Math.abs(ratio - mppRatio) < 0.001) note = 'Punto de máxima potencia · Vmp e Imp producen el mayor producto V × I para estas condiciones.';
    text('lab-point-note', note);
    $('lab-switch').setAttribute('aria-pressed', String(circuitClosed));
    text('lab-switch', circuitClosed ? 'Abrir circuito' : 'Cerrar circuito');
    $('lab-switch-line').setAttribute('d', circuitClosed ? 'M230 55L280 55' : 'M230 55L273 30');
    $('lab-circuit').classList.toggle('is-flowing', point.I > 0.00001);
    $('lab-lamp-glow').setAttribute('opacity', String(clamp(point.P / 65, 0, 1)));
    text('lab-circuit-note', circuitClosed ? 'La luminosidad representa la potencia entregada. Los puntos móviles indican corriente convencional.' : 'El interruptor abierto interrumpe la corriente por la carga. El voltímetro mide el voltaje entre terminales.');
    text('lab-energy-example', `Con ${number(point.P)} W constantes durante 2 horas, la energía sería E = P × t = ${number(point.P * 2)} Wh (${number(point.P * 2 / 1000, 4)} kWh). Es un ejemplo con potencia constante.`);
    rays(m);comparison(m);
    chart($('iv'), 'iv', m, point);chart($('pv'), 'pv', m, point);
    drawParticles(performance.now());
  }

  const canvas = $('motion');
  const context = canvas.getContext('2d');
  function drawParticles(time) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || !modelNow) return;
    const density = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(rect.width * density) || canvas.height !== Math.round(rect.height * density)) {
      canvas.width = Math.round(rect.width * density);canvas.height = Math.round(rect.height * density);
    }
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    const amount = Math.round(22 * clamp(modelNow.effective / 1000, 0, 1));
    const phase = paused || reduce.matches ? 0 : time / 1800;
    for (let i = 0; i < amount; i++) {
      const progress = (phase + i * 0.137) % 1;
      context.beginPath();context.fillStyle = '#82d0f0';
      context.arc(rect.width * (0.38 + 0.21 * progress), rect.height * (0.57 - 0.05 * (i % 4)), 2, 0, Math.PI * 2);context.fill();
    }
  }
  function animate(time) {
    frame = null;
    if (!visible || document.hidden || paused || reduce.matches) return;
    drawParticles(time);
    frame = requestAnimationFrame(animate);
  }
  function syncAnimation() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    const stopped = paused || reduce.matches || !visible || document.hidden;
    section.classList.toggle('lab-paused', stopped);
    $('lab-motion').hidden = reduce.matches;
    $('lab-motion').setAttribute('aria-pressed', String(paused));
    text('lab-motion', paused ? 'Activar animación' : 'Pausar animación');
    if (!stopped) frame = requestAnimationFrame(animate);
    else drawParticles(0);
  }
  $('lab-motion').addEventListener('click', () => { paused = !paused; syncAnimation(); });
  reduce.addEventListener('change', () => { paused = reduce.matches; syncAnimation(); });
  document.addEventListener('visibilitychange', syncAnimation);
  const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; document.body.classList.toggle("lab-helio-visible", visible); syncAnimation(); }, { threshold: 0 });
  observer.observe(section);
  const resize = new ResizeObserver(() => {
    if (!modelNow) return;
    const point = operating(modelNow);
    chart($('iv'), 'iv', modelNow, point);chart($('pv'), 'pv', modelNow, point);drawParticles(0);
  });
  resize.observe(section);
  update();syncAnimation();
})();
