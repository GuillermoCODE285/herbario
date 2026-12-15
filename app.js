(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const escena = $('escena');
  const pista = $('pista');
  const rotulo = $('rotulo'), rotuloComun = $('rotulo-comun'), rotuloCientifico = $('rotulo-cientifico');
  const vacio = $('vacio');
  const cuenta = $('cuenta');
  const filtro = $('filtro');
  const reducir = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------- Datos ---------------- */
  const CLAVE_TENGO = 'herbario.tengo';
  let marcas = {};
  try { marcas = JSON.parse(localStorage.getItem(CLAVE_TENGO)) || {}; } catch (e) { marcas = {}; }
  const guardarMarcas = () => localStorage.setItem(CLAVE_TENGO, JSON.stringify(marcas));

  // Plantas añadidas desde la web: IndexedDB (aguanta fotos; localStorage se queda corto).
  // Cambios a las plantas de la lista (dato y comentario) y fotos propias.
  const CLAVE_CAMBIOS = 'herbario.cambios';
  let cambios = {};
  try { cambios = JSON.parse(localStorage.getItem(CLAVE_CAMBIOS)) || {}; } catch (e) { cambios = {}; }
  const guardarCambios = () => localStorage.setItem(CLAVE_CAMBIOS, JSON.stringify(cambios));
  let fotosPropias = {};

  const bd = new Promise((ok, mal) => {
    const pet = indexedDB.open('herbario', 2);
    pet.onupgradeneeded = () => {
      const b = pet.result;
      if (!b.objectStoreNames.contains('nuevas')) b.createObjectStore('nuevas', { keyPath: 'id' });
      if (!b.objectStoreNames.contains('fotos')) b.createObjectStore('fotos', { keyPath: 'id' });
    };
    pet.onsuccess = () => ok(pet.result);
    pet.onerror = () => mal(pet.error);
  });
  const almacen = (modo) => bd.then((b) => b.transaction('nuevas', modo).objectStore('nuevas'));
  const promesa = (pet) => new Promise((ok, mal) => { pet.onsuccess = () => ok(pet.result); pet.onerror = () => mal(pet.error); });
  const leerNuevas = () => almacen('readonly').then((s) => promesa(s.getAll())).catch(() => []);
  const guardarNueva = (p) => almacen('readwrite').then((s) => promesa(s.put(p)));
  const borrarNueva = (id) => almacen('readwrite').then((s) => promesa(s.delete(id)));
  const fotos = (modo) => bd.then((b) => b.transaction('fotos', modo).objectStore('fotos'));
  const leerFotos = () => fotos('readonly').then((s) => promesa(s.getAll())).catch(() => []);
  const guardarFoto = (id, foto) => fotos('readwrite').then((s) => promesa(s.put({ id, foto })));
  const borrarFoto = (id) => fotos('readwrite').then((s) => promesa(s.delete(id)));

  const datoDe = (p) => (!p.nueva && cambios[p.id] && 'dato' in cambios[p.id] ? cambios[p.id].dato : p.dato || '');
  const comentarioDe = (p) => (p.nueva ? p.comentario : cambios[p.id] && cambios[p.id].comentario) || '';
  const fotoDe = (p) => (!p.nueva && fotosPropias[p.id]) || p.foto;

  let nuevas = [];
  const todas = () => [...nuevas.slice().sort((a, b) => b.creada - a.creada), ...PLANTAS];
  const laTengo = (p) => (p.id in marcas ? marcas[p.id] : !!p.tengo);

  /* ---------------- Carrusel ---------------- */
  let modo = 'todas';
  let lista = [];
  let fichas = [];
  let pos = 0;               // posición continua: índice de la ficha que queda en el centro
  let lado = 200, hueco = 90, paso = 26, ancho = 0, alto = 0, fondo = 60, perspectiva = 1100, angulo = 55, aplanar = 0, juntado = 0;
  const cantos = new WeakMap();   // ficha -> [canto izquierdo, canto derecho]
  const fichaDeCanto = new WeakMap();
  const FONDO = 0.32;        // cuánto se aleja hacia el fondo cada ficha (en lados de ficha)
  const ANGULO = 55;         // giro de las fichas de los lados
  const PARADA = 0;          // en reposo queda una ficha de frente en el centro (pedido el 15/12/2026)
  const GIRO = 0.5;          // la que cruza el centro gira en media posición, pasando de frente (nunca de canto)
  const encaje = (p) => Math.round(p - PARADA) + PARADA;   // posición de parada más cercana
  let porLado = 4.5;         // posiciones a cada lado (4 enteras y la 5.ª entrando); la rueda o el pellizco lo cambian
  const JUNTAR = [2.5, 12];  // de más separadas a más juntas (pedido el 15/12/2026)
  const GROSOR = 0.05;       // grosor de la ficha (en lados de ficha): el canto que se ve al girar
  // Al juntar no se amontonan: giran hacia el canto y el paso se acorta. Al separar, giran menos.
  // Pasado el umbral en que la del centro tapa a sus vecinas, también se aplana: 0 = de frente,
  // 1 = de canto como las demás (solo se ve su lomo).
  function aplanadoCentro() {
    if (porLado <= 4.5) return 0;
    const k = Math.max(0, Math.min(1, ((porLado - 4.5) / (JUNTAR[1] - 4.5) - 0.3) / 0.5));
    return k * k * (3 - 2 * k);
  }
  // juntado: 0 = como de serie, 1 = juntas del todo. Juntas del todo, cada ficha gira lo justo para que, vista
  // desde la cámara, su cara quede de espaldas y solo se vea el canto (las de los extremos, algo más de 90°).
  function anguloActual() {
    juntado = 0;
    if (porLado <= 4.5) return ANGULO - 15 * (4.5 - porLado) / (4.5 - JUNTAR[0]);
    juntado = Math.sqrt((porLado - 4.5) / (JUNTAR[1] - 4.5));
    return ANGULO;
  }
  const anguloDe = (x, z) => juntado
    ? angulo + (90 + Math.atan(Math.abs(x) / (perspectiva - z)) * 180 / Math.PI + 2 - angulo) * juntado
    : angulo;
  const visibles = () => Math.ceil(porLado + 1.5);   // fichas pintadas a cada lado
  const CAIDA = 0.02;        // ruleta: cuánto bajan las fichas de los lados (en lados de ficha)
  const INCLINA = 2.5;        // ruleta: grados que se inclina cada ficha según se aleja del centro
  let abierta = -1;
  let vertical = false;      // móvil en vertical: fichas más grandes y la ficha abierta arriba

  function medir() {
    ancho = innerWidth; alto = innerHeight;
    vertical = alto >= ancho;
    lado = Math.round(vertical ? Math.min(ancho * 0.46, alto * 0.3) : Math.min(alto * 0.5, ancho * 0.27));
    hueco = lado * 0.22;      // hueco a cada lado de la ficha del centro
    fondo = lado * FONDO;
    perspectiva = Math.round(Math.max(1100, ancho * 1.6));
    // 9 a la vista: las de las posiciones ±4 quedan cerca de los bordes (contando lo que
    // encoge la perspectiva al ir hacia el fondo).
    const encoge = perspectiva / (perspectiva + 4.5 * fondo);
    paso = Math.max(lado * 0.08, ((ancho * 0.41) / encoge - hueco) / porLado);
    angulo = anguloActual();
    aplanar = aplanadoCentro();
    pista.style.setProperty('--lado', lado + 'px');
    pista.style.setProperty('--grosor', Math.max(3, lado * GROSOR) + 'px');
    escena.style.perspective = perspectiva + 'px';
    rotulo.style.top = Math.round(alto * 0.49 + lado / 2 + Math.max(14, alto * 0.035)) + 'px';
  }

  function crearFicha(p) {
    const f = document.createElement('div');
    f.className = 'ficha';
    // Los dos cantos (izquierdo y derecho): piezas aparte que siguen a su ficha; se ve el que mira a la cámara.
    cantos.set(f, ['izq', 'der'].map((l) => { const e = document.createElement('div'); e.className = 'canto canto-' + l; e.setAttribute('aria-hidden', 'true'); fichaDeCanto.set(e, f); return e; }));
    pintarFicha(f, p);
    return f;
  }
  function pintarFicha(f, p) {
    f.replaceChildren();
    f.classList.remove('sin-foto');
    const foto = fotoDe(p);
    if (foto) {
      const img = document.createElement('img');
      img.src = foto;
      img.alt = p.comun || p.cientifico;
      img.decoding = 'async';
      img.draggable = false;
      f.append(img);
    } else {
      f.classList.add('sin-foto');
      f.innerHTML = '<span></span>';
      f.firstChild.textContent = p.comun || p.cientifico;
    }
    const c = cantos.get(f);
    if (c) for (const e of c) e.style.backgroundImage = foto ? `url("${String(foto).replace(/"/g, '%22')}")` : '';
  }

  function construir(mantener) {
    const antes = lista[Math.min(lista.length - 1, Math.ceil(pos))];
    const base = todas();
    lista = base.filter((p) => modo === 'todas' || (modo === 'tengo') === laTengo(p));
    pista.replaceChildren();
    fichas = lista.map((p) => { const f = crearFicha(p); pista.append(...cantos.get(f), f); return f; });
    const i = mantener && antes ? lista.indexOf(antes) : -1;
    pos = i >= 0 ? i - PARADA : Math.floor((lista.length - 1) / 2) + PARADA;
    vacio.hidden = lista.length > 0;
    vacio.textContent = modo === 'tengo' ? 'Todavía no has marcado ninguna como tuya.' : '¡Las tienes todas!';
    const tengo = base.filter(laTengo).length;
    cuenta.textContent = `${tengo} de ${base.length} recogidas`;
    colocar();
  }

  function colocar() {
    for (let i = 0; i < fichas.length; i++) {
      const f = fichas[i];
      if (i === abierta) continue;
      const c = cantos.get(f);
      const d = i - pos, ad = Math.abs(d);
      if (ad > visibles()) { f.style.visibility = c[0].style.visibility = c[1].style.visibility = 'hidden'; continue; }
      f.style.visibility = c[0].style.visibility = c[1].style.visibility = '';
      const s = Math.sign(d) || 1;
      const u = ad * 4.5 / porLado;   // distancia en posiciones de serie: la forma de ruleta no cambia con el zoom
      // La ficha que cruza el centro gira de un lado al otro pasando de frente (nunca de canto).
      const t = Math.min(ad / GIRO, 1);
      const g0 = t * t * (3 - 2 * t);
      const g = g0 + (1 - g0) * aplanar;   // muy juntas, también la del centro se pone de canto
      const x = d * paso + s * hueco * (1 - aplanar) * g0;
      // Los de la izquierda enseñan su cara derecha y los de la derecha la izquierda.
      const z = -(1 - g) * lado * 0.10 - Math.min(u, 6) * fondo;   // las de los lados, más al fondo
      const giro = -s * anguloDe(x, z) * g;
      const y = u * u * lado * CAIDA;                 // ruleta: el centro, más alto
      const inclina = s * u * INCLINA;
      const base = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateZ(${inclina.toFixed(2)}deg) rotateY(${giro.toFixed(2)}deg)`;
      f.style.transform = base;
      f.style.zIndex = String(1000 - Math.round(ad * 10));
      const sombra = (0.05 + Math.min(u, 12) * 0.012).toFixed(3);
      f.style.setProperty('--sombra', sombra);
      // Las que pasan de la última posición se desvanecen hacia el borde.
      const vis = Math.max(0, Math.min(1, (porLado + 0.5 - ad) / 0.5)).toFixed(3);
      f.style.setProperty('--vis', vis);
      // Cantos: pegados al borde de la ficha y girados 90°, hacia fuera.
      const m = (lado / 2).toFixed(2);
      c[0].style.transform = base + ` translateX(${-m}px) rotateY(-90deg)`;
      c[1].style.transform = base + ` translateX(${m}px) rotateY(90deg)`;
      for (const e of c) { e.style.setProperty('--vis', vis); e.style.setProperty('--sombra', sombra); }
    }
    pintarRotulo();
  }

  /* Nombre bajo la ficha que pasa por el centro */
  let rotuloDe = null;
  function pintarRotulo() {
    const i = Math.round(pos);
    const p = lista[i];
    const ad = Math.abs(i - pos);
    const v = p && abierta < 0 ? Math.max(0, Math.min(1, (0.3 - ad) / 0.18)) : 0;
    if (p && p !== rotuloDe) {
      rotuloDe = p;
      rotuloComun.textContent = p.comun || p.cientifico || '';
      rotuloCientifico.textContent = p.comun ? (p.cientifico || '') : '';
    }
    rotulo.style.opacity = v.toFixed(3);
    rotulo.style.transform = `translate(-50%, ${((1 - v) * 6).toFixed(1)}px)`;
  }

  /* Movimiento: arrastre con inercia y parada en una ficha */
  let anim = 0;
  function irA(destino, duracion) {
    cancelAnimationFrame(anim);
    destino = Math.max(-PARADA, Math.min(lista.length - 1 + PARADA, destino));
    const desde = pos, dist = destino - desde;
    if (!dist) return;
    const dur = reducir.matches ? 1 : (duracion || Math.min(1400, 480 + Math.abs(dist) * 120));
    const t0 = performance.now();
    const paso_ = (ahora) => {
      const k = Math.min(1, (ahora - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      pos = desde + dist * e;
      colocar();
      if (k < 1) anim = requestAnimationFrame(paso_);
    };
    anim = requestAnimationFrame(paso_);
  }

  let toque = null;
  const pxPorFicha = () => paso * 1.2;   // recorrido del dedo por ficha

  // Pellizco (dos dedos): junta o separa las fichas. Mientras dura no se arrastra; al acabar, el dedo que
  // queda no hace nada hasta que se levantan todos.
  const dedos = new Map();
  let pinza = null, sinArrastre = false;
  const distancia = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  function juntar(n) {
    n = Math.max(JUNTAR[0], Math.min(JUNTAR[1], n));
    if (Math.abs(n - porLado) < 0.001) return;
    porLado = n;
    medir();
    colocar();
  }

  escena.addEventListener('pointerdown', (ev) => {
    if (abierta >= 0 || ev.button > 0) return;
    dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    escena.setPointerCapture(ev.pointerId);
    if (dedos.size === 2) {
      if (toque && toque.movido) irA(encaje(pos), 420);
      toque = null; sinArrastre = true;
      escena.classList.remove('arrastrando');
      pinza = { d0: distancia(), p0: porLado };
      return;
    }
    if (dedos.size > 1 || sinArrastre) return;
    cancelAnimationFrame(anim);
    toque = { x: ev.clientX, y: ev.clientY, pos0: pos, movido: false, muestras: [[ev.timeStamp, ev.clientX]], id: ev.pointerId };
  });
  escena.addEventListener('pointermove', (ev) => {
    if (dedos.has(ev.pointerId)) dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinza && dedos.size >= 2) { juntar(pinza.p0 * pinza.d0 / distancia()); return; }   // separar los dedos = menos fichas
    if (!toque || ev.pointerId !== toque.id) return;
    const dx = ev.clientX - toque.x;
    if (!toque.movido && Math.abs(dx) < 6) return;
    if (!toque.movido) { toque.movido = true; escena.classList.add('arrastrando'); }
    let p = toque.pos0 - dx / pxPorFicha();
    const min = -PARADA, max = lista.length - 1 + PARADA;
    if (p < min) p = min - Math.pow(min - p, 0.7) * 0.6;   // tope elástico
    if (p > max) p = max + Math.pow(p - max, 0.7) * 0.6;
    pos = p;
    colocar();
    toque.muestras.push([ev.timeStamp, ev.clientX]);
    if (toque.muestras.length > 6) toque.muestras.shift();
  });
  const soltar = (ev) => {
    dedos.delete(ev.pointerId);
    if (dedos.size < 2) pinza = null;
    if (!dedos.size) sinArrastre = false;
    if (!toque || ev.pointerId !== toque.id) return;
    escena.classList.remove('arrastrando');
    const t = toque; toque = null;
    if (!t.movido) {
      if (ev.type === 'pointercancel') return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const c = el && el.closest('.canto');   // de canto se toca su lomo
      const f = c ? fichaDeCanto.get(c) : el && el.closest('.ficha');
      if (f) abrir(fichas.indexOf(f));
      return;
    }
    const [ta, xa] = t.muestras[0], [tb, xb] = t.muestras[t.muestras.length - 1];
    const v = tb > ta ? Math.max(-3, Math.min(3, (xb - xa) / (tb - ta))) : 0;   // px/ms, con tope
    const final = pos - Math.max(-6, Math.min(6, (v * 220) / pxPorFicha()));
    irA(encaje(final));
  };
  escena.addEventListener('pointerup', soltar);
  escena.addEventListener('pointercancel', soltar);

  // Rueda del ratón = juntar (hacia abajo / alejar, más fichas) o separar (hacia arriba / acercar, menos).
  // El pellizco del panel táctil llega como Ctrl + rueda y hace lo mismo. El deslizamiento lateral del panel
  // táctil sigue pasando fichas.
  let ruedaFin = 0;
  escena.addEventListener('wheel', (ev) => {
    if (abierta >= 0) return;
    ev.preventDefault();
    const px = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1;
    const dx = ev.deltaX * px, dy = ev.deltaY * px;
    if (ev.ctrlKey || Math.abs(dy) >= Math.abs(dx)) { juntar(porLado * Math.exp(dy * (ev.ctrlKey ? 0.01 : 0.0015))); return; }
    cancelAnimationFrame(anim);
    pos = Math.max(-PARADA, Math.min(lista.length - 1 + PARADA, pos + dx / (pxPorFicha() * 1.2)));
    colocar();
    clearTimeout(ruedaFin);
    ruedaFin = setTimeout(() => irA(encaje(pos), 520), 120);
  }, { passive: false });

  /* ---------------- Ficha abierta ---------------- */
  const detalleTengo = $('detalle-tengo');
  const detalleBorrar = $('detalle-borrar');
  const detalleDato = $('detalle-dato'), detalleComentario = $('detalle-comentario');
  const detalleFoto = $('detalle-foto');

  function ajustarAlto(t) {
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 'px';
  }

  function pintarCredito(p) {
    const c = $('detalle-credito');
    c.replaceChildren();
    if (!p.nueva && fotosPropias[p.id]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Volver a la original';
      b.addEventListener('click', async () => {
        delete fotosPropias[p.id];
        try { await borrarFoto(p.id); } catch (e) { /* se queda solo en memoria */ }
        pintarFicha(fichas[abierta], p);
        pintarCredito(p);
      });
      c.append('Foto tuya · ', b);
    } else if (p.credito && !p.nueva) {
      const a = document.createElement('a');
      a.href = p.credito.fuente; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'Wikimedia Commons';
      c.append(`Foto: ${p.credito.autor ? p.credito.autor + ' · ' : ''}${p.credito.licencia || 'licencia libre'} · `, a);
    } else if (p.nueva) {
      c.textContent = 'Añadida por ti';
    }
  }

  // Dato y comentario: se guardan solos mientras se escribe.
  let guardarEn = 0;
  function guardarTextos() {
    clearTimeout(guardarEn);
    const p = lista[abierta];
    if (!p) return;
    const dato = detalleDato.value.trim(), comentario = detalleComentario.value.trim();
    if (p.nueva) {
      if (p.dato === dato && (p.comentario || '') === comentario) return;
      p.dato = dato; p.comentario = comentario;
      guardarNueva(p).catch(() => {});
    } else {
      const c = cambios[p.id] || {};
      if (dato === (p.dato || '')) delete c.dato; else c.dato = dato;
      if (comentario) c.comentario = comentario; else delete c.comentario;
      if (Object.keys(c).length) cambios[p.id] = c; else delete cambios[p.id];
      guardarCambios();
    }
  }
  [detalleDato, detalleComentario].forEach((t) => {
    t.addEventListener('input', () => {
      ajustarAlto(t);
      clearTimeout(guardarEn);
      guardarEn = setTimeout(guardarTextos, 400);
    });
    t.addEventListener('blur', guardarTextos);
  });

  detalleFoto.addEventListener('change', async () => {
    const a = detalleFoto.files && detalleFoto.files[0];
    detalleFoto.value = '';
    const p = lista[abierta];
    if (!a || !p) return;
    let foto;
    try { foto = await prepararFoto(a); } catch (e) { return; }
    if (p.nueva) {
      p.foto = foto;
      guardarNueva(p).catch(() => {});
    } else {
      fotosPropias[p.id] = foto;
      guardarFoto(p.id, foto).catch(() => {});
    }
    pintarFicha(fichas[abierta], p);
    pintarCredito(p);
  });

  function abrir(i, conTeclado) {
    if (i < 0 || abierta >= 0) return;
    cancelAnimationFrame(anim);
    abierta = i;
    const p = lista[i], f = fichas[i];
    $('detalle-comun').textContent = p.comun || p.cientifico;
    $('detalle-cientifico').textContent = p.comun ? p.cientifico : '';
    detalleDato.value = datoDe(p);
    detalleComentario.value = comentarioDe(p);
    requestAnimationFrame(() => { ajustarAlto(detalleDato); ajustarAlto(detalleComentario); });
    pintarTengo(p);
    detalleBorrar.hidden = !p.nueva;
    detalleBorrar.textContent = 'Borrar';
    detalleBorrar.classList.remove('confirmar');
    pintarCredito(p);

    pista.classList.add('animando');
    f.classList.add('elegida');
    f.style.visibility = '';
    f.style.zIndex = '3000';
    colocarAbierta();
    document.body.classList.add('abierto');
    $('detalle').setAttribute('aria-hidden', 'false');
    if (conTeclado) setTimeout(() => $('cerrar').focus({ preventScroll: true }), 50);
  }

  // La ficha abierta, de frente y grande en la mitad izquierda.
  function colocarAbierta() {
    const f = fichas[abierta];
    if (!f) return;
    const det = $('detalle');
    if (vertical) {
      // En vertical: la ficha arriba, centrada, y el texto debajo.
      const arriba = (parseFloat(getComputedStyle(det.querySelector('.cerrar')).top) || 12) + 52;
      const grande = Math.min(ancho * 0.78, alto * 0.42);
      const y = arriba + grande / 2 - alto * 0.49;
      f.style.transform = `translate3d(0px,${y}px,0) rotateY(0deg) scale(${grande / lado})`;
      det.style.setProperty('--texto-arriba', Math.round(arriba + grande + 22) + 'px');
    } else {
      const grande = Math.min(alto * 0.74, ancho * 0.42);
      const x = ancho * 0.27 - ancho / 2;
      const y = -alto * 0.02;
      f.style.transform = `translate3d(${x}px,${y}px,0) rotateY(0deg) scale(${grande / lado})`;
      det.style.setProperty('--texto-izq', Math.round(ancho * 0.27 + grande / 2 + Math.max(32, ancho * 0.05)) + 'px');
    }
    f.style.setProperty('--sombra', '0');
    f.style.setProperty('--vis', '1');
  }

  function cerrar() {
    if (abierta < 0) return;
    guardarTextos();
    if (document.activeElement && document.activeElement.closest('.detalle')) document.activeElement.blur();
    const f = fichas[abierta];
    const necesitaFiltrar = modo !== 'todas' && ((modo === 'tengo') !== laTengo(lista[abierta]));
    abierta = -1;
    document.body.classList.remove('abierto');
    $('detalle').setAttribute('aria-hidden', 'true');
    colocar();
    setTimeout(() => {
      f.classList.remove('elegida');
      pista.classList.remove('animando');
      if (necesitaFiltrar) construir(true);
    }, 640);
  }

  function pintarTengo(p) {
    const si = laTengo(p);
    detalleTengo.setAttribute('aria-pressed', String(si));
    detalleTengo.querySelector('span').textContent = si ? 'La tengo' : 'Me falta';
  }

  detalleTengo.addEventListener('click', () => {
    const p = lista[abierta];
    if (!p) return;
    const si = !laTengo(p);
    if (p.nueva) { p.tengo = si; guardarNueva(p); } else { marcas[p.id] = si; guardarMarcas(); }
    pintarTengo(p);
    const base = todas();
    cuenta.textContent = `${base.filter(laTengo).length} de ${base.length} recogidas`;
  });

  detalleBorrar.addEventListener('click', async () => {
    const p = lista[abierta];
    if (!p || !p.nueva) return;
    if (!detalleBorrar.classList.contains('confirmar')) {
      detalleBorrar.classList.add('confirmar');
      detalleBorrar.textContent = '¿Borrar? Toca otra vez';
      return;
    }
    await borrarNueva(p.id);
    nuevas = nuevas.filter((n) => n.id !== p.id);
    abierta = -1;
    document.body.classList.remove('abierto');
    pista.classList.remove('animando');
    construir(false);
  });

  $('cerrar').addEventListener('click', cerrar);
  $('detalle').addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) cerrar();
  });

  /* ---------------- Filtro ---------------- */
  const marca = filtro.querySelector('.segmentos-marca');
  function moverMarca() {
    const b = filtro.querySelector('[aria-checked="true"]');
    marca.style.width = b.offsetWidth + 'px';
    marca.style.transform = `translateX(${b.offsetLeft - 2}px)`;
  }
  filtro.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b || b.dataset.filtro === modo) return;
    filtro.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    modo = b.dataset.filtro;
    moverMarca();
    pista.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reducir.matches ? 1 : 380, easing: 'ease-out' });
    construir(false);
  });

  /* ---------------- Menú ---------------- */
  const botonMenu = $('boton-menu'), menuLista = $('menu-lista');
  const menu = (abrirlo) => {
    menuLista.hidden = !abrirlo;
    botonMenu.setAttribute('aria-expanded', String(abrirlo));
  };
  botonMenu.addEventListener('click', (ev) => { ev.stopPropagation(); menu(menuLista.hidden); });
  document.addEventListener('pointerdown', (ev) => {
    if (!menuLista.hidden && !ev.target.closest('.menu')) menu(false);
  });

  /* ---------------- Añadir planta ---------------- */
  const hoja = $('hoja'), form = $('formulario');
  const fotoArchivo = $('foto-archivo'), fotoVista = $('foto-vista'), fotoAviso = $('foto-aviso');
  const campos = { comun: $('campo-comun'), cientifico: $('campo-cientifico'), dato: $('campo-dato'), tengo: $('campo-tengo') };
  const errorHoja = $('hoja-error');
  let fotoNueva = null;

  function abrirHoja() {
    menu(false);
    form.reset();
    fotoNueva = null;
    fotoVista.hidden = true; fotoVista.removeAttribute('src');
    fotoAviso.hidden = false;
    errorHoja.textContent = '';
    hoja.classList.add('visible');
    hoja.setAttribute('aria-hidden', 'false');
  }
  function cerrarHoja() {
    hoja.classList.remove('visible');
    hoja.setAttribute('aria-hidden', 'true');
    document.activeElement && document.activeElement.blur();
  }
  $('menu-anadir').addEventListener('click', abrirHoja);
  $('hoja-cancelar').addEventListener('click', cerrarHoja);
  hoja.addEventListener('click', (ev) => { if (ev.target === hoja) cerrarHoja(); });

  // Reduce la foto a 900 px como mucho para que quepan muchas en el móvil.
  function prepararFoto(archivo) {
    return new Promise((ok, mal) => {
      const url = URL.createObjectURL(archivo);
      const img = new Image();
      img.onload = () => {
        const max = 900, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('foto')); };
      img.src = url;
    });
  }
  fotoArchivo.addEventListener('change', async () => {
    const a = fotoArchivo.files && fotoArchivo.files[0];
    if (!a) return;
    try {
      fotoNueva = await prepararFoto(a);
      fotoVista.src = fotoNueva;
      fotoVista.hidden = false;
      fotoAviso.hidden = true;
      errorHoja.textContent = '';
    } catch (e) {
      errorHoja.textContent = 'No se ha podido abrir esa foto. Prueba con otra.';
    }
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const comun = campos.comun.value.trim(), cientifico = campos.cientifico.value.trim();
    if (!comun && !cientifico) {
      errorHoja.textContent = 'Escribe al menos el nombre común o el científico.';
      campos.comun.focus();
      return;
    }
    const p = {
      id: 'n-' + Date.now().toString(36),
      comun, cientifico,
      dato: campos.dato.value.trim(),
      tengo: campos.tengo.checked,
      foto: fotoNueva,
      nueva: true,
      creada: Date.now()
    };
    try {
      await guardarNueva(p);
    } catch (e) {
      errorHoja.textContent = 'No se ha podido guardar en el móvil. Puede que esté lleno.';
      return;
    }
    nuevas.push(p);
    cerrarHoja();
    if (modo !== 'todas') filtro.querySelector('[data-filtro="todas"]').click();
    construir(false);
    const i = lista.indexOf(p);
    setTimeout(() => { irA(i - PARADA, 700); setTimeout(() => abrir(i), 720); }, 150);
  });

  /* ---------------- Teclado ---------------- */
  addEventListener('keydown', (ev) => {
    if (hoja.classList.contains('visible')) { if (ev.key === 'Escape') cerrarHoja(); return; }
    if (ev.key === 'Escape') { if (!menuLista.hidden) menu(false); else cerrar(); return; }
    if (abierta >= 0) return;
    if (ev.key === 'ArrowRight') irA(encaje(pos) + 1, 620);
    else if (ev.key === 'ArrowLeft') irA(encaje(pos) - 1, 620);
    else if (ev.key === 'Enter' && ev.target === document.body) abrir(Math.min(lista.length - 1, Math.ceil(pos)), true);
  });

  addEventListener('resize', () => {
    medir();
    moverMarca();
    colocarAbierta();
    colocar();
  });

  /* ---------------- Arranque ---------------- */
  medir();
  construir(false);
  const q0 = new URLSearchParams(location.search);
  if (q0.has('i')) { pos = +q0.get('i') || 0; colocar(); }
  if (q0.has('abrir')) { document.body.classList.add('captura'); abrir(+q0.get('abrir') || 0); }
  requestAnimationFrame(moverMarca);
  Promise.all([leerNuevas(), leerFotos()]).then(([n, fs]) => {
    nuevas = n.map((p) => Object.assign(p, { nueva: true }));
    fs.forEach((x) => { fotosPropias[x.id] = x.foto; });
    if ((nuevas.length || fs.length) && abierta < 0) construir(true);
    else if (fs.length) {   // ya había una ficha abierta: solo se cambian las fotos
      fichas.forEach((f, i) => { if (fotosPropias[lista[i].id]) pintarFicha(f, lista[i]); });
      pintarCredito(lista[abierta]);
    }
    // Solo para capturas: ?i=<posición>  ?abrir=<posición>  ?hoja=1
    const q = new URLSearchParams(location.search);
    if (q.has('i')) { pos = +q.get('i') || 0; colocar(); }
    if (q.has('abrir') && abierta < 0) { document.body.classList.add('captura'); abrir(+q.get('abrir') || 0); }
    if (q.has('hoja')) { document.body.classList.add('captura'); abrirHoja(); }
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
