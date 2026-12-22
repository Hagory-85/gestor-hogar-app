/* Gestor Hogar para iPad/iPhone — pantallas.
 * Abre facturas.db (sql.js, SQLite en el navegador), la deja guardada en el propio iPad (IndexedDB) para seguir
 * otro día, y al «Guardar» la entrega con el menú de compartir para dejarla en iCloud Drive. */
"use strict";
const C = window.Conta;
const $ = (s) => document.querySelector(s);
const SQLJS = [
  { js: "lib/sql-wasm.js", dir: "lib/" },  // si has copiado sql.js junto a la app
  { js: "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/sql-wasm.js",
    dir: "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/" },
];
const hoy = new Date();
const E = {  // estado de la app
  SQL: null, db: null, datos: null, nombre: "facturas.db", huellaBase: null, sucio: false, cambiado: null,
  vista: "anio", anio: hoy.getFullYear(), mes: hoy.getMonth() + 1, deshacer: [], rehacer: [],
  opc: Object.assign({ previsto: true, restar: true, rojo: false, calor: true, plegadas: [], filtro: "todo" },
    JSON.parse(localStorage.getItem("opc") || "{}")),
};
const guardarOpc = () => localStorage.setItem("opc", JSON.stringify(E.opc));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ============================================================================================ avisos y preguntas
let tAviso;
function aviso(txt, ms = 2600) {
  const a = $("#aviso");
  a.textContent = txt;
  a.classList.add("ver");
  clearTimeout(tAviso);
  tAviso = setTimeout(() => a.classList.remove("ver"), ms);
}

/** Pregunta con botones: opciones [{texto, valor, prim, peligro}] → Promise(valor o null si se cierra). */
function preguntar(titulo, html, opciones) {
  const d = $("#pregunta");
  $("#p-titulo").textContent = titulo;
  $("#p-texto").innerHTML = html;
  const pie = $("#p-botones");
  pie.innerHTML = "";
  return new Promise((ok) => {
    for (const o of opciones) {
      const b = document.createElement("button");
      b.className = "boton" + (o.prim ? " prim" : "") + (o.peligro ? " peligro" : "");
      b.textContent = o.texto;
      b.onclick = () => { d.close(); ok(o.valor); };
      pie.appendChild(b);
    }
    d.onclose = () => ok(null);
    d.showModal();
  });
}

// ============================================================================================ sql.js
function cargarScript(src) {
  return new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = mal;
    document.head.appendChild(s);
  });
}

async function sqljs() {
  if (E.SQL) return E.SQL;
  let ultimo;
  for (const f of SQLJS) {
    try {
      if (!window.initSqlJs) await cargarScript(f.js);
      E.SQL = await window.initSqlJs({ locateFile: (file) => f.dir + file });
      return E.SQL;
    } catch (e) {
      ultimo = e;
      delete window.initSqlJs;
    }
  }
  throw new Error("No se ha podido cargar SQLite (la primera vez hace falta internet). " + (ultimo?.message || ""));
}

/** Huella del contenido (para saber si el archivo de iCloud ha cambiado desde que lo abriste). */
function huella(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16) + "-" + bytes.length;
}

// ============================================================================================ copia en el iPad
const IDB = { db: null };
function idb() {
  if (IDB.db) return Promise.resolve(IDB.db);
  return new Promise((ok, mal) => {
    const r = indexedDB.open("jd-gestor-hogar", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("sesion");
    r.onsuccess = () => { IDB.db = r.result; ok(IDB.db); };
    r.onerror = () => mal(r.error);
  });
}
async function idbPoner(valor) {
  const db = await idb();
  return new Promise((ok, mal) => {
    const tx = db.transaction("sesion", "readwrite");
    tx.objectStore("sesion").put(valor, "actual");
    tx.oncomplete = ok;
    tx.onerror = () => mal(tx.error);
  });
}
async function idbLeer() {
  const db = await idb();
  return new Promise((ok) => {
    const r = db.transaction("sesion").objectStore("sesion").get("actual");
    r.onsuccess = () => ok(r.result || null);
    r.onerror = () => ok(null);
  });
}

let tCopia;
function copiaLocal(ahora = false) {
  clearTimeout(tCopia);
  const hacer = () => {
    if (!E.db) return;
    idbPoner({ bytes: E.db.export(), nombre: E.nombre, sucio: E.sucio, cambiado: E.cambiado,
      huellaBase: E.huellaBase, abierto: Date.now() }).catch(() => aviso("No se ha podido guardar la copia del iPad"));
  };
  if (ahora) hacer();
  else tCopia = setTimeout(hacer, 700);
}

// ============================================================================================ abrir y guardar
async function cargar(bytes, nombre, huellaBase, sucio, cambiado) {
  $("#cargando").classList.remove("oculto");
  try {
    const SQL = await sqljs();
    const db = new SQL.Database(bytes);
    try {
      C.filas(db, "SELECT count(*) AS n FROM sqlite_master");
    } catch (e) {
      throw new Error("Ese archivo no es una base de datos del programa.");
    }
    C.prepararBase(db);
    C.crearFilasCuenta(db);
    C.actualizarFilasCuenta(db);
    window.Docs.prepararDocs(db);
    if (E.db) E.db.close();
    E.db = db;
    E.nombre = nombre;
    E.huellaBase = huellaBase;
    E.sucio = !!sucio;
    E.cambiado = cambiado || null;
    E.deshacer = [];
    E.rehacer = [];
    E.datos = new C.Datos(C.tablas(db), (sql, p) => db.run(sql, p));
    E.docs = window.Docs.leerDocs(db);
    E.dg = null;
    const anios = E.datos.anios();
    if (!anios.includes(E.anio)) E.anio = anios[anios.length - 1];
    $("#inicio").classList.add("oculto");
    $("#pestanas").classList.remove("oculto");
    mostrar(E.opc.vista || E.vista);
    barra();
    if (E.datos.vacia()) {
      aviso("Esta base de datos aún no tiene contabilidad: impórtala en el PC (Datos → Importar la Excel).", 6000);
    }
  } finally {
    $("#cargando").classList.add("oculto");
  }
}

async function abrirArchivo(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const h = huella(bytes);
  if (E.sucio && E.db) {
    const mismo = h === E.huellaBase;
    const r = await preguntar("Tienes cambios sin guardar", mismo
      ? "<p>En este iPad hay cambios que aún no has guardado en iCloud. El archivo que has elegido es el mismo que " +
        "abriste (no ha cambiado).</p>"
      : "<p>En este iPad hay cambios que aún no has guardado en iCloud, y <b>el archivo de iCloud ha cambiado</b> " +
        "desde que lo abriste aquí (¿lo has abierto o cambiado en el PC?).</p><p>Si abres el de iCloud, pierdes los " +
        "cambios del iPad. Si sigues con los del iPad, al guardar sustituirás lo que se cambió en el PC.</p>",
      [{ texto: "Seguir con los cambios del iPad", valor: "ipad", prim: mismo },
        { texto: "Abrir el de iCloud", valor: "icloud", prim: !mismo }]);
    if (r !== "icloud") return;
  }
  try {
    await cargar(bytes, file.name || "facturas.db", h, false, null);
    copiaLocal(true);
    aviso(`Abierto: ${file.name}`);
  } catch (e) {
    preguntar("No se puede abrir", `<p>${esc(e.message)}</p>`, [{ texto: "Vale", valor: 1, prim: true }]);
  }
}

async function guardar() {
  if (!E.db) return;
  const bytes = E.db.export();
  const archivo = new File([bytes], E.nombre || "facturas.db", { type: "application/octet-stream" });
  let hecho = false;
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      hecho = true;
    } catch (e) {
      if (e.name === "AbortError") return aviso("No se ha guardado");
    }
  }
  if (!hecho) {  // sin menú de compartir (ordenador): se descarga
    const a = document.createElement("a");
    a.href = URL.createObjectURL(archivo);
    a.download = archivo.name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  E.sucio = false;
  E.huellaBase = huella(bytes);
  copiaLocal(true);
  barra();
  aviso("Hecho. Si lo has dejado en iCloud Drive sustituyendo el anterior, ya lo tienes también en el PC.", 5000);
}

// ============================================================================================ cambios y deshacer
function marcarCambio(desc, cambios) {
  E.deshacer.push({ desc, cambios });
  if (E.deshacer.length > 80) E.deshacer.shift();
  E.rehacer = [];
  E.sucio = true;
  E.cambiado = Date.now();
  copiaLocal();
  barra();
}

/** Hace un cambio en celdas guardando cómo estaban para poder deshacerlo. fn() hace el cambio. */
function cambiarCeldas(desc, celdas, fn) {
  const antes = celdas.map(([c, a, m]) => [c, a, m, copia(E.datos.importe(c, a, m))]);
  fn();
  const cambios = antes.map(([c, a, m, f]) => ({ c, a, m, antes: f, despues: copia(E.datos.importe(c, a, m)) }));
  marcarCambio(desc, cambios);
}
const copia = (f) => (f ? Object.assign({}, f) : null);

function deshacer(rehacer = false) {
  const pila = rehacer ? E.rehacer : E.deshacer;
  const paso = pila.pop();
  if (!paso) return;
  for (const x of paso.cambios) E.datos.poner(x.c, x.a, x.m, rehacer ? x.despues : x.antes, false);
  for (const x of (rehacer ? paso.filas : (paso.filas || []).slice().reverse()) || []) ponerFila(x.tabla, x.id, rehacer ? x.despues : x.antes);
  if (paso.filas && paso.filas.some((x) => x.tabla === "diagramas")) E.dg = null;
  E.datos.recalcular();
  (rehacer ? E.deshacer : E.rehacer).push(paso);
  E.sucio = true;
  E.cambiado = Date.now();
  copiaLocal();
  barra();
  pintar();
  aviso(`${rehacer ? "Rehecho" : "Deshecho"}: ${paso.desc}`);
}

function barra() {
  const fecha = E.cambiado ? new Date(E.cambiado).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
  $("#archivo").textContent = E.db ? `${E.nombre}${E.sucio ? ` · sin guardar en iCloud (cambiado ${fecha})` : " · guardado"}` : "Sin base de datos";
  $("#b-guardar").disabled = !E.db;
  $("#b-guardar").classList.toggle("sucio", E.sucio);
  $("#b-deshacer").disabled = !E.deshacer.length;
  $("#b-rehacer").disabled = !E.rehacer.length;
  $("#b-deshacer").title = E.deshacer.length ? `Deshacer: ${E.deshacer[E.deshacer.length - 1].desc}` : "Deshacer";
}

// ============================================================================================ vistas
const VISTAS = ["anio", "mes", "facturas", "nominas", "renta", "est"];

function mostrar(vista) {
  if (!VISTAS.includes(vista)) vista = "anio";
  E.vista = vista;
  E.opc.vista = vista;
  guardarOpc();
  for (const b of document.querySelectorAll("#pestanas button[data-vista]")) b.classList.toggle("activa", b.dataset.vista === vista);
  for (const v of VISTAS) $(`#v-${v}`).classList.toggle("oculto", v !== vista);
  $("#vista").scrollTop = 0;
  pintar();
}

function pintar() {
  if (!E.datos) return;
  ({ anio: pintarAnio, mes: pintarMes, facturas: pintarFacturas, nominas: pintarNominas, renta: pintarRenta, est: pintarEst })[E.vista]();
}

const fmt = (v) => C.importeTxt(v);
const fmtE = (v) => C.euros(v);

function selectorAnio() {
  return `<span class="selector"><button data-a="-1">‹</button><b>${E.anio}</b><button data-a="1">›</button></span>`;
}

function cartasAnio(r) {
  const t = r.total, prev = r.previsto;
  const falta = prev.gasto.reduce((x, y) => x + y, 0) + prev.ahorro.reduce((x, y) => x + y, 0);
  const res = t.ingreso - t.gasto;
  return `<div class="cartas">
    <div class="carta" style="--c:#3E9B4F"><small>Ingresos</small><b>${fmtE(t.ingreso)}</b></div>
    <div class="carta" style="--c:#E5603B"><small>Gastos</small><b>${fmtE(t.gasto)}</b></div>
    <div class="carta" style="--c:#2A7FD4"><small>Ahorro</small><b>${fmtE(t.ahorro)}</b></div>
    <div class="carta" style="--c:${res >= 0 ? "#2E8B3E" : "#C0392B"}"><small>Resultado</small><b>${fmtE(res)}</b><i>ingresos − gastos</i></div>
    <div class="carta" style="--c:#F2A93B"><small>Falta por cargar</small><b>${fmtE(falta)}</b><i>lo previsto del año</i></div>
  </div>`;
}

/** Filas de la tabla del año, en el orden de la Excel (como la tabla del programa del PC). */
function filasAnio(r) {
  const filas = [];
  const plegadas = new Set(E.opc.plegadas);
  const cuenta = (bloque) => {
    const out = [];
    for (const c of r.conceptos) {
      if (c.tipo !== C.TIPO_CUENTA || (c.bloque || "tras_ahorro") !== bloque || !c.activo) continue;
      const vals = r.porConcepto.get(c.id) || new Array(12).fill(null);
      const conV = vals.filter((v) => v !== null);
      let total = null;
      if (conV.length) {
        total = { suma: conV.reduce((x, y) => x + y, 0), ultimo: conV[conV.length - 1], primero: conV[0],
          media: conV.reduce((x, y) => x + y, 0) / conV.length }[c.resumen || "suma"] ?? null;
      }
      out.push({ t: "cuenta", c, vals, total });
    }
    if (out.length) out.push({ t: "hueco" });
    return out;
  };
  filas.push(...cuenta("inicio"));
  for (const [tipo, nombreTipo] of C.TIPOS) {
    const cats = r.categorias.filter((c) => c.tipo === tipo);
    if (!cats.length) {
      if (tipo === "ahorro") filas.push(...cuenta("tras_ahorro"));
      continue;
    }
    const vt = E.opc.restar ? r.previsto[tipo] : r.tipo[tipo];
    const nombreFila = nombreTipo.toUpperCase() + (E.opc.restar ? (tipo === "ingreso" ? " · falta por ingresar" : " · falta por cargar") : "");
    filas.push({ t: "tipo", nombre: nombreFila, vals: vt.map((v) => v || null), total: vt.reduce((x, y) => x + y, 0), clase: tipo });
    for (const cat of cats) {
      const cons = r.conceptos.filter((c) => c.categoria_id === cat.id &&
        (c.activo || r.porConcepto.has(c.id) || [...Array(12).keys()].some((m) => r.celdas.has(`${c.id}|${m + 1}`))));
      const sub = (E.opc.restar ? r.previstoCat : r.porCategoria).get(cat.id) || new Array(12).fill(0);
      const plegada = plegadas.has(cat.id);
      filas.push({ t: "cat", cat, vals: sub.map((v) => v || null), total: sub.reduce((x, y) => x + y, 0), plegada, n: cons.length });
      if (plegada) continue;
      for (const c of cons) {
        const vals = r.porConcepto.get(c.id) || new Array(12).fill(null);
        filas.push({ t: "con", c, vals, total: vals.reduce((x, y) => x + (y || 0), 0) });
      }
    }
    filas.push({ t: "hueco" });
    if (tipo === "ingreso") filas.push(...cuenta("tras_ingresos"));
    else if (tipo === "ahorro") filas.push(...cuenta("tras_ahorro"));
  }
  filas.push(...cuenta("final"));
  return filas;
}

function pintarAnio() {
  const r = E.datos.resumenAnio(E.anio, E.opc.previsto);
  const mesHoy = E.anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 0;
  const filas = filasAnio(r);
  let h = `<div class="herr">${selectorAnio()}
    <button class="chip ${E.opc.previsto ? "on" : ""}" data-opc="previsto">Contar lo previsto</button>
    <button class="chip ${E.opc.restar ? "on" : ""}" data-opc="restar">Totales: restar lo cargado</button>
    <button class="chip ${E.opc.calor ? "on" : ""}" data-opc="calor">Mapa de calor</button>
    <button class="chip ${E.opc.rojo ? "on" : ""}" data-opc="rojo">Lo cargado en rojo</button>
    <span class="espacio"></span><small style="color:var(--texto2)">Toca una casilla para cambiarla</small></div>`;
  h += cartasAnio(r);
  h += `<div class="envoltura ${E.opc.rojo ? "rojo-cargado" : ""}"><table class="anio"><thead><tr><th class="nom">${E.anio}</th>`;
  for (let m = 1; m <= 12; m++) h += `<th class="${m === mesHoy ? "hoy" : ""}">${C.MESES_CORTOS[m - 1]}</th>`;
  h += `<th>Total</th></tr></thead><tbody>`;
  for (const f of filas) {
    if (f.t === "hueco") { h += `<tr class="hueco"><td class="nom"></td><td colspan="13"></td></tr>`; continue; }
    if (f.t === "tipo" || f.t === "cat") {
      const nombre = f.t === "cat" ? `<span class="punto" style="background:${esc(f.cat.color || "#7D8694")}"></span>${esc(f.cat.nombre)}` : esc(f.nombre);
      h += `<tr class="${f.t}${f.plegada ? " plegada" : ""}" ${f.t === "cat" ? `data-cat="${f.cat.id}"` : ""}><td class="nom">${nombre}</td>`;
      for (let m = 0; m < 12; m++) h += `<td class="${m + 1 === mesHoy ? "hoy" : ""}">${fmt(f.vals[m])}</td>`;
      h += `<td class="tot">${fmt(f.total)}</td></tr>`;
      continue;
    }
    const c = f.c;
    if (f.t === "cuenta") {
      const pct = c.formato === "pct";
      const dest = c.destacar ? ` dest" style="--d:${esc(c.destacar)}` : "";
      h += `<tr class="cuenta${dest}"><td class="nom">${c.destacar ? "★ " : ""}${esc(c.nombre)}</td>`;
      for (let m = 0; m < 12; m++) {
        const info = r.cuenta.get(`${c.id}|${m + 1}`);
        const v = f.vals[m];
        const cls = ["v"];
        if (m + 1 === mesHoy) cls.push("hoy");
        if (info?.error) cls.push("err");
        else if (v !== null && ["saldo_inicial", "total", "cuenta", "plan_ahorro"].includes(c.rol)) cls.push(v >= 0 ? "pos" : "neg");
        if (info?.a_mano) cls.push("mano");
        if (info?.nota) cls.push("nota");
        const txt = info?.error ? "⚠" : v === null ? "" : pct ? C.pctTxt(v) : fmt(v);
        h += `<td class="${cls.join(" ")}" data-c="${c.id}" data-m="${m + 1}">${txt}</td>`;
      }
      h += `<td class="tot">${f.total === null ? "" : pct ? C.pctTxt(f.total) : fmt(f.total)}</td></tr>`;
      continue;
    }
    const maxAbs = Math.max(1, ...f.vals.map((v) => Math.abs(v || 0)));
    h += `<tr class="con"><td class="nom" title="${esc(c.nombre)}">${esc(c.nombre)}</td>`;
    for (let m = 0; m < 12; m++) {
      const celda = r.celdas.get(`${c.id}|${m + 1}`);
      const v = f.vals[m];
      const cls = ["v"];
      let estilo = "";
      if (m + 1 === mesHoy) cls.push("hoy");
      let txt = "";
      if (celda) {
        cls.push(celda.estado === "previsto" ? "prev" : "real");
        if ((celda.formula || "").startsWith("=")) cls.push("fml");
        if (celda.nota) cls.push("nota");
        if (celda.error) { cls.push("err"); txt = "⚠"; }
        else if (celda.importe === null || celda.importe === undefined) txt = celda.estado === "previsto" ? "○" : "✓";
        else txt = celda.estado === "previsto" && !E.opc.previsto ? `(${fmt(celda.importe)})` : fmt(v ?? celda.importe);
        if (E.opc.calor && v && celda.estado !== "previsto") {
          estilo = ` style="background:color-mix(in srgb, ${esc(c.color || "#7D8694")} ${Math.round(8 + 30 * Math.abs(v) / maxAbs)}%, var(--panel))"`;
        }
      }
      h += `<td class="${cls.join(" ")}" data-c="${c.id}" data-m="${m + 1}"${estilo}>${txt}</td>`;
    }
    h += `<td class="tot">${f.total ? fmt(f.total) : ""}</td></tr>`;
  }
  h += `</tbody></table></div>`;
  $("#v-anio").innerHTML = h;
  const hoyTh = $("#v-anio thead th.hoy");
  if (hoyTh) {
    const env = $("#v-anio .envoltura");
    env.scrollLeft = Math.max(0, hoyTh.offsetLeft - env.clientWidth / 2);
  }
}

function pintarMes() {
  const r = E.datos.resumenAnio(E.anio, true);
  const m = E.mes;
  const lista = E.datos.mes(E.anio, m);
  const prev = r.previsto;
  const faltaCargar = prev.gasto[m - 1] + prev.ahorro[m - 1];
  const faltaIngresar = prev.ingreso[m - 1];
  const idCuenta = E.datos.filaCuenta("cuenta"), idTotal = E.datos.filaCuenta("total");
  const vCuenta = idCuenta ? r.cuenta.get(`${idCuenta}|${m}`)?.valor : null;
  const vTotal = idTotal ? r.cuenta.get(`${idTotal}|${m}`)?.valor : null;
  const nPend = lista.filter((x) => x.celda.estado === "previsto").length;
  let h = `<div class="herr"><span class="selector"><button data-mm="-1">‹</button><b>${C.MESES[m - 1]} ${E.anio}</b><button data-mm="1">›</button></span>
    <button class="chip ${E.opc.filtro === "todo" ? "on" : ""}" data-filtro="todo">Todo (${lista.length})</button>
    <button class="chip ${E.opc.filtro === "falta" ? "on" : ""}" data-filtro="falta">Falta por cargar (${nPend})</button>
    <button class="chip ${E.opc.filtro === "cargado" ? "on" : ""}" data-filtro="cargado">Cargado (${lista.length - nPend})</button></div>
    <div class="cartas">
      <div class="carta" style="--c:#F2A93B"><small>Falta por cargar</small><b>${fmtE(faltaCargar)}</b></div>
      <div class="carta" style="--c:#8CC97A"><small>Falta por ingresar</small><b>${fmtE(faltaIngresar)}</b></div>
      <div class="carta" style="--c:#2A7FD4"><small>Cuenta ok plus</small><b>${vCuenta === null || vCuenta === undefined ? "—" : fmtE(vCuenta)}</b><i>lo que debería haber en la cuenta</i></div>
      <div class="carta" style="--c:#7E57C2"><small>TOTAL (ingresos − gastos)</small><b>${vTotal === null || vTotal === undefined ? "—" : fmtE(vTotal)}</b></div>
    </div><div class="lista">`;
  const visibles = lista.filter((x) => E.opc.filtro === "todo" || (E.opc.filtro === "falta") === (x.celda.estado === "previsto"));
  if (!visibles.length) h += `<div class="vacio">${lista.length ? "Nada con este filtro." : "Este mes no tiene nada apuntado."}</div>`;
  for (const [tipo, nombreTipo] of C.TIPOS) {
    const deTipo = visibles.filter((x) => x.concepto.tipo === tipo);
    if (!deTipo.length) continue;
    const suma = deTipo.reduce((s, x) => s + (x.celda.importe || 0), 0);
    h += `<div class="grupo"><h3><span>${nombreTipo.toUpperCase()}</span><span>${fmtE(suma)}</span></h3>`;
    let catAnt = null;
    for (const x of deTipo) {
      const c = x.concepto, f = x.celda, prevista = f.estado === "previsto";
      if (c.categoria_id !== catAnt) {
        catAnt = c.categoria_id;
        h += `<h4><span class="punto" style="background:${esc(c.color || "#7D8694")}"></span>${esc(c.categoria)}</h4>`;
      }
      const txt = f.importe === null || f.importe === undefined ? (prevista ? "pendiente" : "✓") : fmtE(f.importe);
      h += `<div class="linea ${prevista ? "prev" : ""}">
        <button class="marca ${prevista ? "" : "real"}" data-marca="${c.id}" aria-label="${prevista ? "Marcar como cargado" : "Volver a previsto"}">${prevista ? "" : "✓"}</button>
        <div class="n">${esc(c.nombre)}<small>${prevista ? "Previsto" : "Cargado"}${f.nota ? " · " + esc(f.nota) : ""}${c.dia_cargo ? ` · día ${c.dia_cargo}` : ""}</small></div>
        <button class="imp" data-c="${c.id}" data-m="${m}">${txt}</button></div>`;
    }
    h += `</div>`;
  }
  h += `</div>`;
  $("#v-mes").innerHTML = h;
}

// ============================================================================================ editor de una casilla
const ED = { c: null, a: null, m: null, estado: "real", cuenta: false };

function abrirEditor(cid, mes) {
  const c = E.datos.concepto(cid);
  if (!c) return;
  const a = E.anio;
  Object.assign(ED, { c: cid, a, m: mes, cuenta: c.tipo === C.TIPO_CUENTA });
  const f = E.datos.importe(cid, a, mes);
  $("#e-titulo").textContent = c.nombre;
  $("#e-sub").textContent = `${C.MESES[mes - 1]} ${a} · ${c.categoria}`;
  $("#e-texto").value = E.datos.textoCelda(cid, a, mes);
  $("#e-nota").value = f?.nota || "";
  ED.estado = f?.estado || (ED.cuenta ? "real" : (a * 12 + mes > hoy.getFullYear() * 12 + hoy.getMonth() + 1 ? "previsto" : "real"));
  $("#e-estado-caja").classList.toggle("oculto", ED.cuenta);
  const info = $("#e-info");
  if (ED.cuenta) {
    const r = E.datos.resumenAnio(a, true).cuenta.get(`${cid}|${mes}`);
    info.innerHTML = `Fórmula de siempre: <b>${esc(r?.formula_def_txt || "—")}</b><br>` +
      (f ? "Este mes está <b>cambiado a mano</b>. «Volver a la fórmula» lo deja como los demás meses." :
        `Ahora vale <b>${r && r.valor !== null ? (c.formato === "pct" ? C.pctTxt(r.valor) : fmtE(r.valor)) : "—"}</b>. Escribe un importe o una fórmula para cambiar solo este mes.`);
    info.classList.remove("oculto");
    $("#e-borrar").textContent = "Volver a la fórmula";
    $("#e-borrar").classList.toggle("oculto", !f);
  } else {
    info.classList.add("oculto");
    $("#e-borrar").textContent = "Borrar";
    $("#e-borrar").classList.toggle("oculto", !f);
  }
  pintarEstado();
  llenarReferencias();
  probar();
  $("#editor").showModal();
  setTimeout(() => { const i = $("#e-texto"); i.focus(); i.select(); }, 80);
}

function pintarEstado() {
  for (const b of document.querySelectorAll("#e-estado button")) b.classList.toggle("on", b.dataset.e === ED.estado);
}

function llenarReferencias() {
  const s = $("#e-ref");
  let h = `<option value="">Añadir una referencia…</option><optgroup label="Totales">`;
  for (const t of ["Ingresos", "Gastos", "Ahorro", "Gastos por cargar", "Ahorro por cargar", "Falta por cargar", "Falta por ingresar", "Ingresos cargados", "Gastos cargados", "Ahorro cargado"]) h += `<option value="total:${t}">${t}</option>`;
  h += `</optgroup>`;
  for (const cat of E.datos.categorias()) {
    h += `<optgroup label="${esc(cat.nombre)}">`;
    if (cat.tipo !== C.TIPO_CUENTA) h += `<option value="cat:${esc(cat.nombre)}">Toda la categoría «${esc(cat.nombre)}»</option>`;
    for (const c of E.datos.conceptos()) if (c.categoria_id === cat.id) h += `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`;
    h += `</optgroup>`;
  }
  s.innerHTML = h;
}

let tProbar;
function probar() {
  clearTimeout(tProbar);
  tProbar = setTimeout(() => {
    const p = $("#e-previo");
    const txt = $("#e-texto").value.trim();
    if (!txt) {
      p.className = "previo";
      p.textContent = ED.cuenta ? "Vacío: vale lo que diga su fórmula de siempre" : (ED.estado === "previsto" ? "Vacío: pendiente (○), se espera el cargo pero no el importe" : "Vacío: ✓ cargado, sin importe");
      return;
    }
    try {
      const v = E.datos.probarTexto(ED.c, ED.a, ED.m, txt);
      const c = E.datos.concepto(ED.c);
      p.className = "previo";
      p.textContent = "= " + (v === null ? "—" : c.formato === "pct" ? C.pctTxt(v) : fmtE(v));
    } catch (e) {
      p.className = "previo error";
      p.textContent = e.message;
    }
  }, 150);
}

function guardarEditor() {
  const txt = $("#e-texto").value.trim();
  const nota = $("#e-nota").value.trim() || null;
  const c = E.datos.concepto(ED.c);
  try {
    cambiarCeldas(`${c.nombre} · ${C.MESES_CORTOS[ED.m - 1].toLowerCase()} ${ED.a}`, [[ED.c, ED.a, ED.m]], () => {
      if (ED.cuenta && !txt) {
        if (nota) E.datos.guardarImporte(ED.c, ED.a, ED.m, null, null, "real", nota);
        else E.datos.borrarImporte(ED.c, ED.a, ED.m);
      } else if (!txt) {
        E.datos.guardarImporte(ED.c, ED.a, ED.m, null, null, ED.estado, nota);
      } else {
        E.datos.guardarTexto(ED.c, ED.a, ED.m, txt, ED.estado, nota);
      }
    });
  } catch (e) {  // no se ha cambiado nada (y no queda nada que deshacer)
    const p = $("#e-previo");
    p.className = "previo error";
    p.textContent = e.message;
    return;
  }
  $("#editor").close();
  pintar();
}

function borrarEditor() {
  const c = E.datos.concepto(ED.c);
  cambiarCeldas(`Borrar ${c.nombre} · ${C.MESES_CORTOS[ED.m - 1].toLowerCase()} ${ED.a}`, [[ED.c, ED.a, ED.m]],
    () => E.datos.borrarImporte(ED.c, ED.a, ED.m));
  $("#editor").close();
  pintar();
}

function insertarReferencia() {
  const nombre = $("#e-ref").value;
  if (!nombre) return;
  const spec = $("#e-refmes").value;
  const i = $("#e-texto");
  let v = i.value;
  const ref = `[${nombre}${spec ? "|" + spec : ""}]`;
  if (!v.trim().startsWith("=")) v = "=" + (v.trim() ? v.trim() + " + " : "");
  const pos = i.selectionStart && i.value.trim().startsWith("=") ? i.selectionStart : v.length;
  const antes = v.slice(0, pos), despues = v.slice(pos);
  const sep = /[\]\d)]\s*$/.test(antes) ? " + " : "";
  i.value = antes + sep + ref + despues;
  $("#e-ref").value = "";
  i.focus();
  probar();
}

// ============================================================================================ eventos
function alternarEstado(cid, mes) {
  const f = E.datos.importe(cid, E.anio, mes);
  if (!f) return;
  const nuevo = f.estado === "previsto" ? "real" : "previsto";
  const c = E.datos.concepto(cid);
  cambiarCeldas(`${c.nombre}: ${nuevo === "real" ? "cargado" : "previsto"}`, [[cid, E.anio, mes]],
    () => E.datos.cambiarEstado(cid, E.anio, mes, nuevo));
  pintar();
  aviso(`${c.nombre}: ${nuevo === "real" ? "✓ cargado" : "○ previsto"}`, 1600);
}

function cambiarAnio(paso) {
  const anios = E.datos.anios();
  const n = E.anio + paso;
  if (n < anios[0] - 1 || n > Math.max(anios[anios.length - 1], hoy.getFullYear()) + 1) return;
  E.anio = n;
  pintar();
}

async function menu() {
  const r = await preguntar("Gestor Hogar", `<p style="color:var(--texto2)">${E.db ? esc(E.nombre) + (E.sucio ? " · <b>tiene cambios sin guardar en iCloud</b>" : " · guardado") : "Sin base de datos"}</p>`,
    [{ texto: "Abrir otra / volver a abrir de iCloud", valor: "abrir", prim: true },
      ...(E.db ? [{ texto: "Cerrar", valor: "cerrar" }] : []),
      { texto: "Volver", valor: null }]);
  if (r === "abrir") $("#f-abrir").click();
  if (r === "cerrar") {
    if (E.sucio) {
      const s = await preguntar("Cerrar", "<p>Tienes cambios sin guardar en iCloud. Se quedan guardados en este iPad y podrás seguir con ellos.</p>",
        [{ texto: "Guardar ahora", valor: "g", prim: true }, { texto: "Cerrar igualmente", valor: "c" }]);
      if (s === "g") return guardar();
      if (s !== "c") return;
    }
    copiaLocal(true);
    $("#inicio").classList.remove("oculto");
    $("#pestanas").classList.add("oculto");
    for (const v of VISTAS) $(`#v-${v}`).classList.add("oculto");
    $("#b-seguir").classList.remove("oculto");
  }
}

function eventos() {
  $("#b-abrir").onclick = () => $("#f-abrir").click();
  $("#f-abrir").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) abrirArchivo(f);
  };
  $("#b-seguir").onclick = () => continuarCopia();
  $("#b-guardar").onclick = guardar;
  $("#b-deshacer").onclick = () => deshacer(false);
  $("#b-rehacer").onclick = () => deshacer(true);
  $("#b-menu").onclick = menu;
  for (const b of document.querySelectorAll("#pestanas button")) b.onclick = () => mostrar(b.dataset.vista);
  eventosVistas();
  $("#vista").addEventListener("click", (e) => {
    const t = e.target.closest("[data-a],[data-mm],[data-opc],[data-filtro],[data-cat],[data-marca],td.v,button.imp");
    if (!t || !E.datos) return;
    if (t.dataset.a) cambiarAnio(Number(t.dataset.a));
    else if (t.dataset.mm) {
      let m = E.mes + Number(t.dataset.mm);
      if (m < 1) { m = 12; E.anio--; }
      if (m > 12) { m = 1; E.anio++; }
      E.mes = m;
      pintar();
    } else if (t.dataset.opc) {
      E.opc[t.dataset.opc] = !E.opc[t.dataset.opc];
      guardarOpc();
      pintar();
    } else if (t.dataset.filtro) {
      E.opc.filtro = t.dataset.filtro;
      guardarOpc();
      pintar();
    } else if (t.dataset.cat && t.tagName === "TR") {
      if (!e.target.closest(".nom")) return;
      const id = Number(t.dataset.cat), p = new Set(E.opc.plegadas);
      p.has(id) ? p.delete(id) : p.add(id);
      E.opc.plegadas = [...p];
      guardarOpc();
      pintar();
    } else if (t.dataset.marca) alternarEstado(Number(t.dataset.marca), E.mes);
    else if (t.dataset.c) abrirEditor(Number(t.dataset.c), Number(t.dataset.m));
  });
  // en la tabla del año: mantener pulsado una casilla = cargado ↔ previsto
  let tPulsar = null, celdaPulsada = null;
  $("#vista").addEventListener("touchstart", (e) => {
    const td = e.target.closest("td.v");
    if (!td || !td.classList.contains("prev") && !td.classList.contains("real")) return;
    celdaPulsada = td;
    tPulsar = setTimeout(() => {
      tPulsar = null;
      alternarEstado(Number(td.dataset.c), Number(td.dataset.m));
      celdaPulsada = "hecho";
    }, 550);
  }, { passive: true });
  const soltar = (e) => {
    if (tPulsar) clearTimeout(tPulsar);
    tPulsar = null;
    if (celdaPulsada === "hecho") { e.preventDefault(); e.stopPropagation(); }
    celdaPulsada = null;
  };
  $("#vista").addEventListener("touchend", soltar, true);
  $("#vista").addEventListener("touchmove", () => { if (tPulsar) clearTimeout(tPulsar); tPulsar = null; }, { passive: true });

  $("#e-texto").addEventListener("input", probar);
  $("#e-texto").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); guardarEditor(); } });
  $("#e-guardar").onclick = guardarEditor;
  $("#e-cancelar").onclick = () => $("#editor").close();
  $("#e-borrar").onclick = borrarEditor;
  $("#e-anadir").onclick = insertarReferencia;
  $("#e-ref").onchange = insertarReferencia;
  for (const b of document.querySelectorAll("#e-estado button")) b.onclick = () => { ED.estado = b.dataset.e; pintarEstado(); probar(); };

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      deshacer(e.shiftKey);
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      guardar();
    }
  });
  window.addEventListener("beforeunload", (e) => {
    copiaLocal(true);
    if (E.sucio) { e.preventDefault(); e.returnValue = ""; }
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") copiaLocal(true); });
}

async function continuarCopia() {
  const s = await idbLeer();
  if (!s) return;
  try {
    await cargar(s.bytes, s.nombre, s.huellaBase, s.sucio, s.cambiado);
    if (s.sucio) aviso("Sigues con la copia del iPad: tiene cambios que aún no has guardado en iCloud.", 4500);
  } catch (e) {
    aviso(e.message, 5000);
  }
}

async function arrancar() {
  eventos();
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  const s = await idbLeer().catch(() => null);
  if (s && s.bytes) {
    $("#b-seguir").classList.remove("oculto");
    $("#b-seguir").textContent = `Seguir con la copia de este iPad (${s.nombre}${s.sucio ? ", con cambios sin guardar" : ""})`;
    await continuarCopia();
  }
  sqljs().catch(() => {});  // que se vaya cargando
}
window.addEventListener("DOMContentLoaded", arrancar);  // cuando ya están cargados todos los archivos
