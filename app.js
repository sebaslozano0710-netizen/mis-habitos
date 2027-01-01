'use strict';

/*
  Cómo se guardan los datos (en el localStorage del celular):
  {
    version: 1,
    habitos:  [{ id, nombre, emoji, color, dias: [0..6], creado: 'AAAA-MM-DD', borrado: null | fecha,
                 horario: [{ desde: fecha, dias }] }],   // qué días tocaba en cada época
    registro: { 'AAAA-MM-DD': [ids de los hábitos cumplidos ese día] },
    tareas:   [{ id, nombre, color, limite: null | fecha, creada: fecha, hecha: null | fecha }]
  }
  Los hábitos borrados y las tareas hechas solo se ocultan: así queda el historial.
*/

const CLAVE = 'mis-habitos';
const LARGO_MAXIMO = 80;
const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6];
// 0 = domingo, igual que Date.getDay(). Se muestran empezando en lunes.
const SEMANA = [
  [1, 'L', 'lun', 'lunes'], [2, 'M', 'mar', 'martes'], [3, 'X', 'mié', 'miércoles'],
  [4, 'J', 'jue', 'jueves'], [5, 'V', 'vie', 'viernes'], [6, 'S', 'sáb', 'sábado'],
  [0, 'D', 'dom', 'domingo'],
];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Cada color es una clase .c-<nombre> en styles.css
const COLORES = ['rojo', 'azul', 'verde', 'dorado', 'morado', 'naranja', 'turquesa', 'rosado'];
const EMOJIS = ['⭐', '🏋️', '💧', '📖', '🗣️', '🏃', '⚽', '🧘', '😴', '🥗', '💊', '🦷',
  '💻', '✍️', '🎸', '🧹', '💰', '🙏'];

const $ = (id) => document.getElementById(id);

// ---------- Fechas ----------
// Se guardan como texto 'AAAA-MM-DD': así se comparan con < y > directamente.

// Fecha local. No se usa toISOString() porque da la hora UTC: en Colombia
// la app cambiaría de día a las 7 p. m.
function fechaLocal(d = new Date()) {
  const dos = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

// A mediodía, para que un cambio de horario de verano no mueva el día.
function aDate(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}

function sumarDias(fecha, n) {
  const d = aDate(fecha);
  d.setDate(d.getDate() + n);
  return fechaLocal(d);
}

const diaSemana = (fecha) => aDate(fecha).getDay();
const lunesDe = (fecha) => sumarDias(fecha, -((diaSemana(fecha) + 6) % 7));

function esFecha(x) {
  return typeof x === 'string' && /^2\d{3}-\d{2}-\d{2}$/.test(x) && fechaLocal(aDate(x)) === x;
}

function fechaCorta(fecha) {
  const d = aDate(fecha);
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
}

function fechaLarga(fecha) {
  return aDate(fecha).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}

// ---------- Datos ----------

const estadoVacio = () => ({ version: 1, habitos: [], registro: {}, tareas: [] });

function esValido(d) {
  const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const item = (x) => esObjeto(x) && typeof x.id === 'string' && typeof x.nombre === 'string';
  return esObjeto(d) && d.version === 1
    && Array.isArray(d.habitos) && d.habitos.every((h) => item(h) && Array.isArray(h.dias))
    && Array.isArray(d.tareas) && d.tareas.every(item)
    && esObjeto(d.registro) && Object.values(d.registro).every(Array.isArray);
}

// El color menos usado entre lo que está visible: así no se repiten hasta agotar los 8.
function colorLibre(lista) {
  const usos = (c) => lista.filter((x) => x.color === c && !x.borrado && !x.hecha).length;
  return COLORES.reduce((mejor, c) => (usos(c) < usos(mejor) ? c : mejor));
}

// Completa lo que se guardó con versiones anteriores de la app y descarta fechas inválidas.
function completar(datos) {
  for (const lista of [datos.habitos, datos.tareas]) {
    for (const x of lista) if (!COLORES.includes(x.color)) x.color = colorLibre(lista);
  }
  for (const h of datos.habitos) {
    if (!EMOJIS.includes(h.emoji)) [h.emoji] = EMOJIS;
    if (!esFecha(h.creado)) h.creado = fechaLocal();
    const horarioValido = Array.isArray(h.horario) && h.horario.length > 0
      && h.horario.every((e) => esFecha(e?.desde) && Array.isArray(e.dias));
    if (!horarioValido) h.horario = [{ desde: h.creado, dias: h.dias }];
  }
  for (const t of datos.tareas) if (!esFecha(t.limite)) t.limite = null;
  for (const f of Object.keys(datos.registro)) if (!esFecha(f)) delete datos.registro[f];
  return datos;
}

function cargar() {
  const texto = localStorage.getItem(CLAVE);
  if (texto === null) return estadoVacio();
  try {
    const datos = JSON.parse(texto);
    if (esValido(datos)) return completar(datos);
  } catch { /* se trata abajo, igual que un formato inválido */ }
  // Datos dañados: se apartan en otra clave en vez de sobrescribirlos.
  localStorage.setItem(`${CLAVE}-danado-${Date.now()}`, texto);
  alert('No pude leer tus datos guardados. Dejé una copia aparte y empiezo de cero.');
  return estadoVacio();
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(estado));
  } catch {
    alert('No se pudo guardar el último cambio. Revisa el espacio del celular.');
  }
}

let estado = cargar();

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const cumplido = (id, fecha = fechaLocal()) => (estado.registro[fecha] ?? []).includes(id);

function alternarHabito(id, fecha = fechaLocal()) {
  if (fecha > fechaLocal()) return; // no se puede cumplir algo por adelantado
  const hechos = estado.registro[fecha] ?? [];
  estado.registro[fecha] = hechos.includes(id) ? hechos.filter((x) => x !== id) : [...hechos, id];
  actualizar();
}

// Un hábito empieza cuando se creó, o antes si marcaste días anteriores.
function inicioDe(h) {
  return Object.keys(estado.registro)
    .filter((f) => cumplido(h.id, f))
    .reduce((min, f) => (f < min ? f : min), h.creado);
}

// ¿Ese día de la semana tocaba, según el horario que tenía el hábito en esa fecha?
function tocaba(h, fecha) {
  const epoca = h.horario.filter((e) => e.desde <= fecha).pop() ?? h.horario[0];
  return epoca.dias.includes(diaSemana(fecha));
}

/*
  Racha: se recorre día por día desde el inicio hasta hoy.
  - Cumplido: suma 1 (también si ese día no tocaba).
  - Tocaba y no se cumplió: vuelve a 0, excepto hoy, que todavía no acaba.
  - No tocaba: no cambia nada.
*/
function calcularRacha(h) {
  const hoy = fechaLocal();
  const inicio = inicioDe(h);
  let actual = 0;
  let mejor = 0;
  for (let f = inicio; f <= hoy; f = sumarDias(f, 1)) {
    if (cumplido(h.id, f)) actual += 1;
    else if (f !== hoy && tocaba(h, f)) actual = 0;
    mejor = Math.max(mejor, actual);
  }
  return { inicio, actual, mejor };
}

function completarTarea(tarea) {
  tarea.hecha = fechaLocal();
  actualizar();
  mostrarAviso(`Hecha: ${tarea.nombre}`, () => {
    // Se busca de nuevo por si los datos se recargaron mientras tanto.
    const actual = estado.tareas.find((t) => t.id === tarea.id);
    if (actual) actual.hecha = null;
    actualizar();
  });
}

function actualizar() {
  guardar();
  pintar();
}

// ---------- Pantalla ----------

// Siempre textContent y nunca innerHTML: lo que escribas se muestra como texto,
// no se ejecuta como código.
function crear(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function textoDias(dias) {
  return dias.length === 7
    ? 'Todos los días'
    : SEMANA.filter(([n]) => dias.includes(n)).map(([, , corto]) => corto).join(', ');
}

function botonMarcar(item, marcado, alTocar, ...contenido) {
  const boton = crear('button', 'marcar');
  boton.type = 'button';
  boton.id = `marcar-${item.id}`;
  boton.setAttribute('role', 'checkbox');
  boton.setAttribute('aria-checked', String(marcado));
  boton.append(...contenido);
  boton.addEventListener('click', alTocar);
  return boton;
}

function botonEditar(item, tipo) {
  const boton = crear('button', 'editar', '⋯');
  boton.type = 'button';
  boton.setAttribute('aria-label', `Editar ${item.nombre}`);
  boton.addEventListener('click', () => abrirDialogo(tipo, item));
  return boton;
}

function tarjetaHabito(h) {
  const li = crear('li', `c-${h.color}`);
  const emoji = crear('span', 'emoji', h.emoji);
  emoji.setAttribute('aria-hidden', 'true');
  const nombre = crear('span', 'nombre', h.nombre);
  const { actual } = calcularRacha(h);
  if (actual > 0) {
    // Apagada mientras no cumplas lo de hoy
    const racha = crear('span', cumplido(h.id) ? 'racha' : 'racha apagada', `🔥 ${actual}`);
    racha.setAttribute('role', 'img');
    racha.setAttribute('aria-label', `Racha de ${actual}`);
    nombre.append(racha);
  }
  const pie = crear('span', 'pie');
  pie.append(nombre, crear('span', 'casilla'));
  li.append(
    botonMarcar(h, cumplido(h.id), () => alternarHabito(h.id), emoji, pie),
    botonEditar(h, 'habito'),
  );
  return li;
}

function textoLimite(limite) {
  const hoy = fechaLocal();
  if (limite < hoy) return `⚠️ Venció el ${fechaCorta(limite)}`;
  if (limite === hoy) return 'Vence hoy';
  if (limite === sumarDias(hoy, 1)) return 'Vence mañana';
  const [, , corto] = SEMANA.find(([n]) => n === diaSemana(limite));
  return `Vence el ${corto} ${fechaCorta(limite)}`;
}

function filaTarea(t) {
  const li = crear('li', `c-${t.color}`);
  const nombre = crear('span', 'nombre', t.nombre);
  if (t.limite) {
    const urgente = t.limite <= fechaLocal();
    nombre.append(crear('span', urgente ? 'detalle urgente' : 'detalle', textoLimite(t.limite)));
  }
  li.append(
    botonMarcar(t, false, () => completarTarea(t), crear('span', 'casilla'), nombre),
    botonEditar(t, 'tarea'),
  );
  return li;
}

// Primero las que tienen fecha, de la más urgente a la más lejana.
function porUrgencia(a, b) {
  if (a.limite === b.limite) return 0;
  if (!a.limite) return 1;
  if (!b.limite) return -1;
  return a.limite < b.limite ? -1 : 1;
}

function filaOtroDia(h) {
  const li = crear('li', `c-${h.color}`);
  const nombre = crear('span', 'nombre', `${h.emoji} ${h.nombre}`);
  const { actual } = calcularRacha(h);
  nombre.append(crear('span', 'detalle', textoDias(h.dias) + (actual ? ` · 🔥 ${actual}` : '')));
  li.append(nombre, botonEditar(h, 'habito'));
  return li;
}

let pagina = 'habitos';

function irA(nueva) {
  pagina = nueva;
  document.body.dataset.pagina = nueva;
  for (const p of ['habitos', 'tareas', 'calendario']) $(`pagina-${p}`).hidden = nueva !== p;
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.ir === nueva) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  $('anadir').setAttribute('aria-label', nueva === 'habitos' ? 'Añadir hábito' : 'Añadir tarea');
  window.scrollTo(0, 0);
  pintarBarraEstado();
}

// ---------- Calendario ----------

// vista: 'mes' | 'semana'. filtro: 'todo' | 'tareas' | id de un hábito. dia: el día escogido.
const cal = { vista: 'mes', filtro: 'todo', dia: fechaLocal() };

function rangoVisible() {
  if (cal.vista === 'semana') {
    const lunes = lunesDe(cal.dia);
    return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  }
  const d = aDate(cal.dia);
  const total = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const primero = `${cal.dia.slice(0, 8)}01`;
  return Array.from({ length: total }, (_, i) => sumarDias(primero, i));
}

function moverCalendario(sentido) {
  const rango = rangoVisible();
  // El día siguiente al último visible, o el anterior al primero, cae en el otro mes o semana.
  cal.dia = sentido > 0 ? sumarDias(rango[rango.length - 1], 1) : sumarDias(rango[0], -1);
  const nuevo = rangoVisible();
  cal.dia = nuevo.includes(fechaLocal()) ? fechaLocal() : nuevo[0];
  pintarCalendario();
}

const tareasDel = (fecha) => estado.tareas.filter((t) => t.limite === fecha);

// Los borrados solo aparecen en los días en que sí se cumplieron.
function habitosDel(fecha, inicios) {
  return estado.habitos.filter((h) => cumplido(h.id, fecha)
    || (!h.borrado && fecha >= inicios.get(h.id) && tocaba(h, fecha)));
}

function celda(fecha, habito, inicio) {
  const hoy = fechaLocal();
  const boton = crear('button', 'dia');
  boton.type = 'button';
  boton.id = `dia-${fecha}`;
  boton.append(crear('span', fecha === hoy ? 'numero hoy' : 'numero', String(aDate(fecha).getDate())));
  const descripcion = [fechaLarga(fecha)];

  if (habito) {
    if (cumplido(habito.id, fecha)) {
      boton.classList.add('hecho', `c-${habito.color}`);
      descripcion.push('cumplido');
    } else if (fecha < hoy && fecha >= inicio && tocaba(habito, fecha)) {
      boton.classList.add('falto');
      descripcion.push('no cumplido');
    }
  } else {
    const hechos = cal.filtro === 'todo' ? estado.habitos.filter((h) => cumplido(h.id, fecha)) : [];
    const tareas = tareasDel(fecha);
    const puntos = crear('span', 'puntos');
    for (const h of hechos) {
      puntos.append(cal.vista === 'semana'
        ? crear('span', 'mini', h.emoji)
        : crear('span', `punto c-${h.color}`));
    }
    for (const t of tareas) puntos.append(crear('span', `punto tarea c-${t.color}${t.hecha ? ' lista' : ''}`));
    boton.append(puntos);
    if (hechos.length) descripcion.push(`hábitos cumplidos: ${hechos.length}`);
    if (tareas.length) descripcion.push(`tareas: ${tareas.length}`);
  }
  boton.setAttribute('aria-label', descripcion.join(', '));
  boton.setAttribute('aria-pressed', String(fecha === cal.dia));
  boton.addEventListener('click', () => { cal.dia = fecha; pintarCalendario(); });
  return boton;
}

function ficha(valor, texto, color) {
  const b = crear('button', color ? `ficha c-${color}` : 'ficha', texto);
  b.type = 'button';
  b.id = `filtro-${valor}`;
  b.setAttribute('aria-pressed', String(cal.filtro === valor));
  b.addEventListener('click', () => { cal.filtro = valor; pintarCalendario(); });
  return b;
}

function filaDetalle(item, tipo, marcado, alTocar) {
  const li = crear('li', `c-${item.color}${marcado ? '' : ' sin-hacer'}`);
  const esTarea = tipo === 'tarea';
  const nombre = crear('span', 'nombre', esTarea ? item.nombre : `${item.emoji} ${item.nombre}`);
  if (esTarea) nombre.append(crear('span', 'detalle', marcado ? 'Tarea hecha' : 'Tarea pendiente'));
  if (esTarea && marcado) li.classList.add('tachada');
  const boton = botonMarcar(item, marcado, alTocar, crear('span', 'casilla'), nombre);
  boton.id = `cal-${item.id}`;
  boton.disabled = Boolean(item.borrado);
  li.append(boton);
  if (!item.borrado) li.append(botonEditar(item, tipo));
  return li;
}

function pintarDetalle(habito, inicios) {
  const filas = [];
  if (cal.filtro !== 'tareas' && cal.dia <= fechaLocal()) {
    for (const h of habito ? [habito] : habitosDel(cal.dia, inicios)) {
      filas.push(filaDetalle(h, 'habito', cumplido(h.id, cal.dia), () => alternarHabito(h.id, cal.dia)));
    }
  }
  if (!habito) {
    for (const t of tareasDel(cal.dia)) {
      filas.push(filaDetalle(t, 'tarea', Boolean(t.hecha), () => {
        if (t.hecha) { t.hecha = null; actualizar(); } else completarTarea(t);
      }));
    }
  }
  $('detalle-titulo').textContent = fechaLarga(cal.dia);
  $('detalle-lista').replaceChildren(...filas);
  $('detalle-vacio').hidden = filas.length > 0;
  $('detalle-vacio').textContent = habito && cal.dia > fechaLocal()
    ? 'Este día todavía no llega.'
    : 'No hay nada este día.';
}

function textoResumen(rango, habito) {
  const periodo = cal.vista === 'mes' ? 'este mes' : 'esta semana';
  if (!habito) {
    const n = rango.reduce((suma, f) => suma + tareasDel(f).length, 0);
    return `${n} ${n === 1 ? 'tarea' : 'tareas'} con fecha ${periodo}`;
  }
  const hoy = fechaLocal();
  const { inicio, actual, mejor } = calcularRacha(habito);
  const hechos = rango.filter((f) => cumplido(habito.id, f)).length;
  const perdidos = rango.filter((f) => f >= inicio && f < hoy && !cumplido(habito.id, f) && tocaba(habito, f)).length;
  return `Cumpliste ${hechos} de ${hechos + perdidos} · 🔥 ${actual} · Mejor racha: ${mejor}`;
}

function pintarCalendario() {
  const enfocado = document.activeElement?.id;
  const activos = estado.habitos.filter((h) => !h.borrado);
  const habito = activos.find((h) => h.id === cal.filtro);
  if (!habito && cal.filtro !== 'tareas') cal.filtro = 'todo';
  const inicios = new Map(activos.map((h) => [h.id, inicioDe(h)]));
  const rango = rangoVisible();

  const d = aDate(cal.dia);
  const mes = MESES[d.getMonth()];
  $('periodo').textContent = cal.vista === 'mes'
    ? `${mes[0].toUpperCase()}${mes.slice(1)} ${d.getFullYear()}`
    : `${fechaCorta(rango[0])} – ${fechaCorta(rango[6])}`;
  $('cal-hoy').hidden = rango.includes(fechaLocal());
  for (const v of ['semana', 'mes']) $(`vista-${v}`).setAttribute('aria-pressed', String(cal.vista === v));

  const desplazado = $('filtros').scrollLeft;
  $('filtros').replaceChildren(
    ficha('todo', 'Todo'),
    ficha('tareas', 'Tareas'),
    ...activos.map((h) => ficha(h.id, `${h.emoji} ${h.nombre}`, h.color)),
  );
  $('filtros').scrollLeft = desplazado;

  const huecos = (diaSemana(rango[0]) + 6) % 7;
  $('cuadricula').className = `cuadricula ${cal.vista}`;
  $('cuadricula').replaceChildren(
    ...Array.from({ length: huecos }, () => crear('span')),
    ...rango.map((f) => celda(f, habito, habito && inicios.get(habito.id))),
  );

  $('leyenda-habito').hidden = !habito;
  $('leyenda-habito').className = `leyenda c-${habito?.color ?? 'rojo'}`;
  $('leyenda-todo').hidden = cal.filtro !== 'todo';
  $('resumen').textContent = textoResumen(rango, habito);
  pintarDetalle(habito, inicios);

  if (enfocado && document.activeElement?.id !== enfocado) $(enfocado)?.focus({ preventScroll: true });
}

// La barra de arriba del iPhone toma el color de la página.
function pintarBarraEstado() {
  $('color-barra').content = getComputedStyle(document.body).backgroundColor;
}
let diaPintado = '';

function pintar() {
  const ahora = new Date();
  const enfocado = document.activeElement?.id;
  const hoy = fechaLocal(ahora);
  // Si cambió el día y el calendario estaba en "hoy", pasa al nuevo hoy.
  if (cal.dia === diaPintado) cal.dia = hoy;
  diaPintado = hoy;

  $('fecha').textContent = fechaLarga(hoy);

  const habitos = estado.habitos.filter((h) => !h.borrado);
  const deHoy = habitos.filter((h) => h.dias.includes(ahora.getDay()));
  const otros = habitos.filter((h) => !h.dias.includes(ahora.getDay()));
  const hechos = deHoy.filter((h) => cumplido(h.id)).length;
  const tareas = estado.tareas.filter((t) => !t.hecha).sort(porUrgencia);

  $('avance').hidden = deHoy.length === 0;
  $('barra').max = deHoy.length || 1;
  $('barra').value = hechos;
  $('conteo').textContent = `${hechos} de ${deHoy.length}`;

  $('lista-habitos').replaceChildren(...deHoy.map(tarjetaHabito));
  $('vacio-habitos').hidden = deHoy.length > 0;
  $('vacio-habitos').textContent = habitos.length
    ? 'Hoy no te toca ningún hábito.'
    : 'Toca + para añadir tu primer hábito, por ejemplo: ir al gym.';

  $('otros-dias').hidden = otros.length === 0;
  $('lista-otros').replaceChildren(...otros.map(filaOtroDia));

  $('pendientes').hidden = tareas.length === 0;
  $('pendientes').textContent = tareas.length === 1 ? '1 pendiente' : `${tareas.length} pendientes`;
  $('lista-tareas').replaceChildren(...tareas.map(filaTarea));
  $('vacio-tareas').hidden = tareas.length > 0;

  pintarCalendario();
  pintarCopia();

  if (enfocado) $(enfocado)?.focus({ preventScroll: true });
}

let temporizador;
let accionDeshacer = null;

function mostrarAviso(texto, deshacer) {
  clearTimeout(temporizador);
  $('aviso-texto').textContent = texto;
  accionDeshacer = deshacer;
  $('aviso').hidden = false;
  temporizador = setTimeout(ocultarAviso, 6000);
}

function ocultarAviso() {
  clearTimeout(temporizador);
  $('aviso').hidden = true;
  accionDeshacer = null;
}

// ---------- Diálogo para añadir y editar ----------

let edicion = { tipo: 'habito', id: null };

// Grupo de botones donde solo uno queda escogido.
function escoger(grupo, valor) {
  for (const b of $(grupo).children) b.setAttribute('aria-pressed', String(b.dataset.valor === valor));
}
const escogido = (grupo) => $(grupo).querySelector('[aria-pressed="true"]').dataset.valor;

function abrirDialogo(tipo, item = null, limite = '') {
  edicion = { tipo, id: item?.id ?? null };
  const esHabito = tipo === 'habito';
  $('dialogo-titulo').textContent = item
    ? (esHabito ? 'Editar hábito' : 'Editar tarea')
    : (esHabito ? 'Nuevo hábito' : 'Nueva tarea');
  $('nombre').value = item?.nombre ?? '';
  $('campo-dias').hidden = !esHabito;
  $('campo-emoji').hidden = !esHabito;
  $('campo-limite').hidden = esHabito;
  $('limite').value = item?.limite ?? limite;
  $('info-racha').hidden = !(esHabito && item);
  if (esHabito && item) {
    const { actual, mejor } = calcularRacha(item);
    $('info-racha').textContent = `🔥 Racha actual: ${actual} · Mejor: ${mejor}`;
  }
  escoger('emojis', item?.emoji ?? EMOJIS[0]);
  escoger('colores', item?.color ?? colorLibre(esHabito ? estado.habitos : estado.tareas));
  const dias = item?.dias ?? TODOS_LOS_DIAS;
  for (const b of $('dias').children) {
    b.setAttribute('aria-pressed', String(dias.includes(Number(b.dataset.dia))));
  }
  $('error').textContent = '';
  $('borrar').hidden = !item;
  $('dialogo').showModal();
  if (!item) $('nombre').focus();
}

function enviarFormulario(evento) {
  evento.preventDefault();
  const nombre = $('nombre').value.trim().slice(0, LARGO_MAXIMO);
  const dias = [...$('dias').children]
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => Number(b.dataset.dia));
  const esHabito = edicion.tipo === 'habito';

  if (!nombre) { $('error').textContent = 'Escribe un nombre.'; return; }
  if (esHabito && dias.length === 0) { $('error').textContent = 'Escoge al menos un día.'; return; }

  if (!esHabito && ($('limite').validity.badInput || ($('limite').value && !esFecha($('limite').value)))) {
    $('error').textContent = 'Revisa la fecha límite.';
    return;
  }

  const lista = esHabito ? estado.habitos : estado.tareas;
  const hoy = fechaLocal();
  const color = escogido('colores');
  const campos = esHabito ? { nombre, emoji: escogido('emojis'), color, dias }
    : { nombre, color, limite: $('limite').value || null };
  const existente = lista.find((x) => x.id === edicion.id);
  if (existente) {
    // Si cambian los días, el horario anterior se conserva para no dañar la racha vieja.
    if (esHabito && String([...dias].sort()) !== String([...existente.dias].sort())) {
      existente.horario = [...existente.horario.filter((e) => e.desde !== hoy), { desde: hoy, dias }];
    }
    Object.assign(existente, campos);
  } else if (esHabito) {
    lista.push({ id: nuevoId(), ...campos, creado: hoy, borrado: null, horario: [{ desde: hoy, dias }] });
  } else {
    lista.push({ id: nuevoId(), ...campos, creada: hoy, hecha: null });
  }
  $('dialogo').close();
  actualizar();
}

function borrarActual() {
  const { tipo, id } = edicion;
  if (!confirm(`¿Borrar "${$('nombre').value.trim()}"?`)) return;
  if (tipo === 'habito') {
    const habito = estado.habitos.find((h) => h.id === id);
    if (habito) habito.borrado = fechaLocal();
  } else {
    estado.tareas = estado.tareas.filter((t) => t.id !== id);
  }
  $('dialogo').close();
  actualizar();
}

// ---------- Copia de seguridad ----------

const CLAVE_COPIA = `${CLAVE}-ultima-copia`;
const TAMANO_MAXIMO = 5 * 1024 * 1024; // lo que suele caber en localStorage

function pintarCopia() {
  const ultima = localStorage.getItem(CLAVE_COPIA);
  $('copia-info').textContent = esFecha(ultima)
    ? `Última copia: ${fechaCorta(ultima)}. Guárdala fuera de la app, por ejemplo en iCloud.`
    : 'Todavía no tienes copia. Si borras la app, pierdes tus datos.';
}

async function guardarCopia() {
  const nombre = `mis-habitos-${fechaLocal()}.json`;
  const archivo = new File([JSON.stringify(estado, null, 2)], nombre, { type: 'application/json' });
  if (navigator.canShare?.({ files: [archivo] })) {
    // En el iPhone abre el menú de compartir: ahí se escoge "Guardar en Archivos".
    try {
      await navigator.share({ files: [archivo] });
    } catch (e) {
      if (e.name !== 'AbortError') alert('No se pudo guardar la copia. Intenta de nuevo.');
      return;
    }
  } else {
    const enlace = crear('a');
    enlace.href = URL.createObjectURL(archivo);
    enlace.download = nombre;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 60000);
  }
  localStorage.setItem(CLAVE_COPIA, fechaLocal());
  pintarCopia();
}

async function restaurarCopia(evento) {
  const [archivo] = evento.target.files;
  if (!archivo) return;
  let datos = null;
  try {
    if (archivo.size <= TAMANO_MAXIMO) datos = JSON.parse(await archivo.text());
  } catch { /* se avisa abajo */ }
  evento.target.value = ''; // permite escoger el mismo archivo otra vez
  if (!esValido(datos)) {
    alert('Ese archivo no es una copia de esta app. No se cambió nada.');
    return;
  }
  completar(datos);
  const habitos = datos.habitos.filter((h) => !h.borrado).length;
  const tareas = datos.tareas.filter((t) => !t.hecha).length;
  if (!confirm(`La copia tiene ${habitos} hábitos y ${tareas} tareas pendientes. ¿Reemplazar lo que tienes ahora?`)) return;
  const anterior = estado;
  estado = datos;
  actualizar();
  mostrarAviso('Copia restaurada', () => { estado = anterior; actualizar(); });
}

// ---------- Arranque ----------

for (const [numero, letra, , largo] of SEMANA) {
  const b = crear('button', '', letra);
  b.type = 'button';
  b.dataset.dia = numero;
  b.setAttribute('aria-label', largo);
  b.addEventListener('click', () => {
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
  });
  $('dias').append(b);
}

for (const [grupo, valores] of [['emojis', EMOJIS], ['colores', COLORES]]) {
  for (const valor of valores) {
    const b = crear('button', grupo === 'colores' ? `c-${valor}` : '', grupo === 'emojis' ? valor : '');
    b.type = 'button';
    b.dataset.valor = valor;
    if (grupo === 'colores') b.setAttribute('aria-label', valor);
    b.addEventListener('click', () => escoger(grupo, valor));
    $(grupo).append(b);
  }
}

for (const b of document.querySelectorAll('nav button')) {
  b.addEventListener('click', () => irA(b.dataset.ir));
}
$('anadir').addEventListener('click', () => {
  // Desde el calendario se añade una tarea para el día escogido.
  const conFecha = pagina === 'calendario' && cal.dia >= fechaLocal();
  abrirDialogo(pagina === 'habitos' ? 'habito' : 'tarea', null, conFecha ? cal.dia : '');
});
$('copia-guardar').addEventListener('click', guardarCopia);
$('copia-restaurar').addEventListener('click', () => $('copia-archivo').click());
$('copia-archivo').addEventListener('change', restaurarCopia);
$('quitar-limite').addEventListener('click', () => { $('limite').value = ''; });
$('cal-antes').addEventListener('click', () => moverCalendario(-1));
$('cal-despues').addEventListener('click', () => moverCalendario(1));
$('cal-hoy').addEventListener('click', () => { cal.dia = fechaLocal(); pintarCalendario(); });
for (const v of ['semana', 'mes']) {
  $(`vista-${v}`).addEventListener('click', () => { cal.vista = v; pintarCalendario(); });
}
for (const [, letra] of SEMANA) $('dias-semana').append(crear('span', '', letra));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', pintarBarraEstado);
$('formulario').addEventListener('submit', enviarFormulario);
$('cancelar').addEventListener('click', () => $('dialogo').close());
$('borrar').addEventListener('click', borrarActual);
$('deshacer').addEventListener('click', () => {
  accionDeshacer?.();
  ocultarAviso();
});

// Si la app queda abierta y cambia el día, los hábitos se reinician solos.
function revisarDia() {
  if (fechaLocal() !== diaPintado) pintar();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarDia(); });
setInterval(revisarDia, 30000);

// Si está abierta en dos pestañas, ambas quedan con los mismos datos.
window.addEventListener('storage', (e) => {
  if (e.key === CLAVE) { estado = cargar(); pintar(); }
});

irA('habitos');
pintar();

// Abrir sin internet. No aplica si se abre con doble clic en el PC (file://).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Sin modo offline:', e));
}
// Le pide al navegador que no borre los datos para liberar espacio.
navigator.storage?.persist?.().catch(() => {});
