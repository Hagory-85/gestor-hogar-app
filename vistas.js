/* JD - Gestor Hogar para iPad/iPhone — pantallas de Facturas, Nóminas, Renta y Estadísticas.
 * Usa lo de app.js (E, $, esc, aviso, preguntar, cambiarFilas…) y docs.js (Docs). */
"use strict";
const D = window.Docs;
const eur = (v) => C.euros(v);

// ============================================================================================ filas (cambios y deshacer)
/** Pone una fila de una tabla (o la borra si fila es null), en el archivo y en la memoria. */
function ponerFila(tabla, id, fila) {
  const lista = E.docs[tabla];
  const i = lista.findIndex((x) => x.id === id);
  if (!fila) {
    E.db.run(`DELETE FROM ${tabla} WHERE id=?`, [id]);
    if (i >= 0) lista.splice(i, 1);
    return;
  }
  const f = Object.assign({}, fila, { id });
  const cols = Object.keys(f);
  E.db.run(`INSERT OR REPLACE INTO ${tabla} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => (f[c] === undefined ? null : f[c])));
  if (i >= 0) lista[i] = f;
  else lista.push(f);
}

function nuevoId(tabla) {
  const r = C.filas(E.db, `SELECT COALESCE(MAX(id), 0) + 1 AS id FROM ${tabla}`)[0];
  return Math.max(r.id, ...E.docs[tabla].map((x) => x.id + 1), 1);
}

/** Cambia filas guardando cómo estaban, para poder deshacerlo: cambios = [[tabla, id, filaNueva|null]]. */
function cambiarFilas(desc, cambios) {
  const filas = cambios.map(([tabla, id, nueva]) => {
    const antes = E.docs[tabla].find((x) => x.id === id);
    return { tabla, id, antes: antes ? Object.assign({}, antes) : null, despues: nueva ? Object.assign({}, nueva, { id }) : null };
  });
  for (const x of filas) ponerFila(x.tabla, x.id, x.despues);
  E.deshacer.push({ desc, cambios: [], filas });
  if (E.deshacer.length > 80) E.deshacer.shift();
  E.rehacer = [];
  E.sucio = true;
  E.cambiado = Date.now();
  copiaLocal();
  barra();
}

// ============================================================================================ ficha (editar un registro)
const NOMBRE_FICHA = { facturas: "factura", nominas: "nómina", rentas: "declaración" };
const FICHA = { tabla: null, id: null };

function opcionesCampo(tabla, campo) {
  if (tabla === "facturas" && campo === "tipo") return D.TIPOS.map((t) => [t[0], t[1]]);
  if (tabla === "nominas" && campo === "tipo") return D.TIPOS_NOMINA;
  if (tabla === "rentas" && D.OPC_RENTA[campo]) return D.OPC_RENTA[campo].map((x) => [x, x]);
  return null;
}

function abrirFicha(tabla, id, plantilla) {
  const fila = id ? E.docs[tabla].find((x) => x.id === id) : Object.assign({}, plantilla || {});
  if (!fila) return;
  Object.assign(FICHA, { tabla, id });
  $("#f-titulo").textContent = id ? tituloFicha(tabla, fila) : `Nueva ${NOMBRE_FICHA[tabla]}`;
  $("#f-sub").textContent = id ? subtituloFicha(tabla, fila) : "Escribe lo que sepas; lo demás se puede dejar vacío.";
  let h = `<div class="rejilla">`;
  for (const [c, etiqueta, t] of D.CAMPOS[tabla]) {
    if (D.SOLO_INFO.has(c)) continue;
    const v = fila[c];
    const opc = opcionesCampo(tabla, c);
    let ctrl;
    if (t === "bool") {
      ctrl = `<label class="interruptor"><input type="checkbox" data-campo="${c}" ${v ? "checked" : ""}><span>${esc(etiqueta)}</span></label>`;
      h += `<div class="ancho2">${ctrl}</div>`;
      continue;
    }
    if (opc) {
      const lista = opc.slice();
      if (v && !lista.some((o) => o[0] === v)) lista.push([v, v]);
      ctrl = `<select class="txt" data-campo="${c}"><option value=""></option>${lista.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
    } else if (t === "fecha") {
      const f = D.aFecha(v);
      ctrl = `<input class="txt" type="date" data-campo="${c}" value="${f ? f.toISOString().slice(0, 10) : ""}">`;
    } else if (t === "mes") {
      ctrl = `<input class="txt" type="month" data-campo="${c}" value="${esc(v || "")}">`;
    } else if (t === "num" || t === "int") {
      ctrl = `<input class="txt" inputmode="decimal" data-campo="${c}" data-tipo="${t}" value="${v === null || v === undefined ? "" : esc(C.numTxt(v))}">`;
    } else {
      ctrl = `<input class="txt" data-campo="${c}" value="${esc(v ?? "")}" autocapitalize="sentences">`;
    }
    h += `<div class="${c === "comentario" ? "ancho2" : ""}"><label class="campo">${esc(etiqueta)}</label>${ctrl}</div>`;
  }
  h += `</div>`;
  h += infoFicha(tabla, fila);
  $("#f-cuerpo").innerHTML = h;
  $("#f-error").textContent = "";
  $("#f-borrar").classList.toggle("oculto", !id);
  $("#ficha").showModal();
  $("#f-cuerpo").scrollTop = 0;
}

function tituloFicha(tabla, f) {
  if (tabla === "facturas") return `${D.NOMBRE_TIPO[f.tipo] || "Factura"} · ${f.proveedor || ""}`;
  if (tabla === "nominas") return `Nómina ${D.periodoTxt(f.periodo).toLowerCase()}${f.tipo && f.tipo !== "mensual" ? " · " + (D.NOMBRE_TIPO_NOMINA[f.tipo] || f.tipo) : ""}`;
  return `Renta ${f.ejercicio || ""} · ${f.tipo_doc || ""}`;
}

function subtituloFicha(tabla, f) {
  if (tabla === "facturas") return [f.numero && `Nº ${f.numero}`, D.fechaTxt(f.fecha)].filter(Boolean).join(" · ");
  if (tabla === "nominas") return [f.empresa, f.titular].filter(Boolean).join(" · ");
  return [f.contribuyente, f.estado].filter(Boolean).join(" · ");
}

function infoFicha(tabla, f) {
  let h = "";
  const des = D.json(f.desglose);
  if (des.length) {
    h += `<h4 class="sub">${tabla === "nominas" ? "Conceptos de la nómina" : "Desglose"}</h4><table class="mini">`;
    for (const x of des) {
      const clase = tabla === "nominas" ? ({ dev: "devengo", ded: "deducción", info: "informativo" }[x[2]] || "") : "";
      h += `<tr><td>${esc(x[0])}${clase ? ` <small>${clase}</small>` : ""}</td><td class="n">${x[1] === null || x[1] === undefined ? "" : eur(x[1])}</td></tr>`;
    }
    h += `</table>`;
  }
  const cas = D.json(f.casillas);
  if (cas.length) {
    h += `<h4 class="sub">Casillas (${cas.length})</h4><table class="mini">`;
    for (const x of cas) h += `<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td><td class="n">${x[2] === null || x[2] === undefined ? "" : eur(x[2])}</td></tr>`;
    h += `</table>`;
  }
  const pag = D.json(f.pagadores);
  if (pag.length) {
    h += `<h4 class="sub">Pagadores</h4><table class="mini">`;
    for (const x of pag) h += `<tr><td>${esc(x[1] || "")}<br><small>${esc(x[0] || "")}</small></td>${x.slice(2).map((v) => `<td class="n">${v === null || v === undefined ? "" : eur(v)}</td>`).join("")}</tr>`;
    h += `</table>`;
  }
  const info = [];
  if (f.archivo) info.push(`PDF: <b>${esc(f.archivo)}</b> (está en el PC, en la carpeta de la base de datos)`);
  if (f.alta) info.push(`Añadida el ${esc(f.alta)}${f.lector ? ` · leída con ${esc(f.lector)}` : ""}`);
  if (info.length) h += `<div class="info">${info.join("<br>")}</div>`;
  return h;
}

function guardarFicha() {
  const { tabla, id } = FICHA;
  const antes = id ? E.docs[tabla].find((x) => x.id === id) : null;
  const fila = Object.assign({}, antes || {});
  try {
    for (const el of $("#f-cuerpo").querySelectorAll("[data-campo]")) {
      const c = el.dataset.campo;
      if (el.type === "checkbox") fila[c] = el.checked ? 1 : 0;
      else if (el.dataset.tipo === "num" || el.dataset.tipo === "int") {
        const txt = el.value.trim();
        if (!txt) fila[c] = null;
        else {
          let v;
          try { v = C.calcularTexto(txt).v; } catch (e) { throw new Error(`«${txt}» no es un número (${el.closest("div").querySelector("label").textContent})`); }
          fila[c] = el.dataset.tipo === "int" ? Math.round(v) : v;
        }
      } else fila[c] = el.value.trim() || (el.type === "date" || el.type === "month" ? null : "");
    }
  } catch (e) {
    $("#f-error").textContent = e.message;
    return;
  }
  if (tabla === "facturas") {
    if (!fila.tipo) return ($("#f-error").textContent = "Elige el tipo de factura.");
    if (!fila.unidad) fila.unidad = D.UNIDAD_TIPO[fila.tipo] || "";
  }
  if (tabla === "nominas" && !fila.periodo) return ($("#f-error").textContent = "Pon el mes de la nómina.");
  if (tabla === "rentas" && !fila.ejercicio) return ($("#f-error").textContent = "Pon el ejercicio (el año de la renta).");
  if (!id) {
    const ahora = new Date();
    fila.alta = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")} ${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
    fila.lector = "a mano (iPad)";
    for (const [c, , t] of D.CAMPOS[tabla]) if (t === "json" && fila[c] === undefined) fila[c] = "[]";
  }
  const nid = id || nuevoId(tabla);
  cambiarFilas(`${id ? "Cambiar" : "Nueva"} ${NOMBRE_FICHA[tabla]}: ${tituloFicha(tabla, fila)}`, [[tabla, nid, fila]]);
  $("#ficha").close();
  pintar();
  aviso(id ? "Guardado" : `Añadida: ${tituloFicha(tabla, fila)}`);
}

async function borrarFicha() {
  const { tabla, id } = FICHA;
  const fila = E.docs[tabla].find((x) => x.id === id);
  if (!fila) return;
  const r = await preguntar(`Borrar ${NOMBRE_FICHA[tabla]}`, `<p>¿Borrar <b>${esc(tituloFicha(tabla, fila))}</b>?</p>` +
    (fila.archivo ? `<p style="color:var(--texto2)">El PDF no se borra: se queda en el PC.</p>` : "") +
    `<p style="color:var(--texto2)">Se puede deshacer con ↶.</p>`,
  [{ texto: "Cancelar", valor: null }, { texto: "Borrar", valor: "si", peligro: true }]);
  if (r !== "si") return;
  cambiarFilas(`Borrar ${NOMBRE_FICHA[tabla]}: ${tituloFicha(tabla, fila)}`, [[tabla, id, null]]);
  $("#ficha").close();
  pintar();
}

// ============================================================================================ facturas
function pintarFacturas() {
  const F = E.opc.fac || (E.opc.fac = { anio: "todos", tipo: "todos", buscar: "", sinPagar: false });
  const todas = E.docs.facturas;
  const anioDe = (f) => (D.aFecha(f.fecha) || D.periodo(f)[0] || new Date(0)).getUTCFullYear();
  const anios = [...new Set(todas.map(anioDe))].filter((a) => a > 1970).sort((a, b) => b - a);
  const q = C.quitarAcentos(F.buscar || "").toLowerCase();
  const lista = todas.filter((f) => (F.anio === "todos" || anioDe(f) === F.anio) && (F.tipo === "todos" || (f.tipo || "otros") === F.tipo) &&
    (!F.sinPagar || !f.pagada) && (!q || C.quitarAcentos([f.proveedor, f.numero, f.comentario, f.contrato, D.NOMBRE_TIPO[f.tipo]].join(" ")).toLowerCase().includes(q)))
    .sort((a, b) => (b.desde || b.fecha || "").localeCompare(a.desde || a.fecha || "") || b.id - a.id);
  const pagado = lista.reduce((s, f) => s + (D.gasto(f) || 0), 0);
  const conDias = lista.filter((f) => D.periodo(f)[1] > 1);
  const dias = conDias.reduce((s, f) => s + D.periodo(f)[1], 0);
  const alMes = dias ? conDias.reduce((s, f) => s + (D.gasto(f) || 0), 0) / dias * 30 : null;
  const sinPagar = lista.filter((f) => !f.pagada);
  let h = `<div class="herr">
    <select class="chip" data-fac="anio"><option value="todos">Todos los años</option>${anios.map((a) => `<option ${a === F.anio ? "selected" : ""}>${a}</option>`).join("")}</select>
    <button class="chip ${F.tipo === "todos" ? "on" : ""}" data-factipo="todos">Todas</button>
    ${D.TIPOS.filter((t) => todas.some((f) => (f.tipo || "otros") === t[0])).map((t) => `<button class="chip ${F.tipo === t[0] ? "on" : ""}" data-factipo="${t[0]}"><span class="punto" style="background:${t[3]}"></span>${t[1]}</button>`).join("")}
    <button class="chip ${F.sinPagar ? "on" : ""}" data-fac="sinPagar">Sin pagar</button>
    <input class="buscar" type="search" placeholder="Buscar…" value="${esc(F.buscar || "")}" data-fac="buscar">
    <span class="espacio"></span><button class="boton prim peque" data-nuevo="facturas">+ Nueva factura</button></div>
    <div class="cartas">
      <div class="carta" style="--c:#2A5CA8"><small>Pagado</small><b>${eur(pagado)}</b><i>${lista.length} facturas</i></div>
      <div class="carta" style="--c:#F2A93B"><small>Gasto al mes</small><b>${alMes === null ? "—" : eur(alMes)}</b><i>de media (por días)</i></div>
      <div class="carta" style="--c:${sinPagar.length ? "#C0392B" : "#2E8B3E"}"><small>Sin pagar</small><b>${sinPagar.length ? eur(sinPagar.reduce((s, f) => s + (D.gasto(f) || 0), 0)) : "Ninguna"}</b><i>${sinPagar.length ? sinPagar.length + " facturas" : "todo pagado"}</i></div>
    </div>`;
  const huecos = D.huecos(F.tipo === "todos" ? todas : todas.filter((f) => (f.tipo || "otros") === F.tipo));
  if (huecos.length) h += `<details class="avisos"><summary>⚠ ${huecos.length} periodo${huecos.length > 1 ? "s" : ""} sin factura</summary>${huecos.map((x) => `<div>${esc(x)}</div>`).join("")}</details>`;
  h += `<div class="lista">`;
  if (!lista.length) h += `<div class="vacio">${todas.length ? "Ninguna factura con estos filtros." : "Esta base de datos no tiene facturas."}</div>`;
  let grupo = null;
  for (const f of lista) {
    const fe = D.aFecha(f.desde) || D.aFecha(f.fecha);
    const g = fe ? `${C.MESES[fe.getUTCMonth()]} ${fe.getUTCFullYear()}` : "Sin fecha";
    if (g !== grupo) {
      if (grupo !== null) h += `</div>`;
      grupo = g;
      h += `<div class="grupo"><h3><span>${g}</span><span></span></h3>`;
    }
    const [ini, dias] = D.periodo(f);
    const per = f.desde && f.hasta ? `${D.fechaTxt(f.desde)} – ${D.fechaTxt(f.hasta)} · ${dias} días` : D.fechaTxt(f.fecha);
    const cons = f.consumo ? ` · ${C.numTxt(f.consumo)} ${esc(f.unidad || D.UNIDAD_TIPO[f.tipo] || "")}` : "";
    h += `<div class="linea toca" data-ficha="facturas" data-id="${f.id}"><span class="bola" style="background:${D.COLOR_TIPO[f.tipo] || "#8E9AAB"}"></span>
      <div class="n"><b>${esc(f.proveedor || D.NOMBRE_TIPO[f.tipo] || "Factura")}</b> <small class="tipo">${esc(D.NOMBRE_TIPO[f.tipo] || f.tipo || "")}</small><small>${per}${cons}${f.comentario ? " · " + esc(f.comentario) : ""}</small></div>
      <div class="der"><b>${eur(D.gasto(f))}</b>${f.pagada ? "" : `<button class="etq roja" data-pagar="${f.id}">Sin pagar</button>`}</div></div>`;
  }
  if (grupo !== null) h += `</div>`;
  h += `</div>`;
  $("#v-facturas").innerHTML = h;
}

// ============================================================================================ nóminas
function pintarNominas() {
  const N = E.opc.nom || (E.opc.nom = { anio: "todos" });
  const todas = E.docs.nominas;
  const anioDe = (n) => parseInt((n.periodo || "").slice(0, 4), 10) || 0;
  const anios = [...new Set(todas.map(anioDe))].filter(Boolean).sort((a, b) => b - a);
  if (N.anio !== "todos" && !anios.includes(N.anio)) N.anio = anios[0] || "todos";
  const lista = todas.filter((n) => N.anio === "todos" || anioDe(n) === N.anio)
    .sort((a, b) => (b.periodo || "").localeCompare(a.periodo || "") || (b.fecha_abono || "").localeCompare(a.fecha_abono || ""));
  const s = (k) => lista.reduce((t, n) => t + (n[k] || 0), 0);
  const bruto = s("devengos"), irpf = s("irpf");
  let h = `<div class="herr">
    <button class="chip ${N.anio === "todos" ? "on" : ""}" data-nomanio="todos">Todas</button>
    ${anios.map((a) => `<button class="chip ${N.anio === a ? "on" : ""}" data-nomanio="${a}">${a}</button>`).join("")}
    <span class="espacio"></span><button class="boton prim peque" data-nuevo="nominas">+ Nueva nómina</button></div>
    <div class="cartas">
      <div class="carta" style="--c:#2E8B3E"><small>Neto cobrado</small><b>${eur(s("liquido"))}</b><i>${lista.length} nóminas</i></div>
      <div class="carta" style="--c:#2A5CA8"><small>Bruto</small><b>${eur(bruto)}</b></div>
      <div class="carta" style="--c:#C0504D"><small>IRPF</small><b>${eur(irpf)}</b><i>${bruto ? C.pctTxt(irpf / bruto) + " del bruto" : ""}</i></div>
      <div class="carta" style="--c:#4F81BD"><small>Seguridad Social</small><b>${eur(s("seg_social"))}</b></div>
    </div>`;
  const huecos = D.huecosNominas(todas);
  if (huecos.length) h += `<details class="avisos"><summary>⚠ Faltan nóminas</summary>${huecos.map((x) => `<div>${esc(x)}</div>`).join("")}</details>`;
  h += `<div class="lista">`;
  if (!lista.length) h += `<div class="vacio">${todas.length ? "Ninguna nómina en este año." : "Esta base de datos no tiene nóminas."}</div>`;
  let anioG = null;
  for (const n of lista) {
    const a = anioDe(n);
    if (a !== anioG) {
      if (anioG !== null) h += `</div>`;
      anioG = a;
      const del = lista.filter((x) => anioDe(x) === a);
      h += `<div class="grupo"><h3><span>${a || "Sin mes"}</span><span>${eur(del.reduce((t, x) => t + (x.liquido || 0), 0))} netos</span></h3>`;
    }
    const tipo = n.tipo && n.tipo !== "mensual" ? ` <small class="tipo">${esc(D.NOMBRE_TIPO_NOMINA[n.tipo] || n.tipo)}</small>` : "";
    const pct = n.devengos && n.irpf ? ` (${C.pctTxt(n.irpf / n.devengos)})` : "";
    h += `<div class="linea toca" data-ficha="nominas" data-id="${n.id}"><span class="bola" style="background:#2E8B3E"></span>
      <div class="n"><b>${esc(D.periodoTxt(n.periodo))}</b>${tipo}<small>${esc(n.empresa || "")}${n.devengos ? ` · bruto ${eur(n.devengos)}` : ""}${n.irpf ? ` · IRPF ${eur(n.irpf)}${pct}` : ""}</small></div>
      <div class="der"><b>${eur(n.liquido)}</b></div></div>`;
  }
  if (anioG !== null) h += `</div>`;
  h += `</div>`;
  $("#v-nominas").innerHTML = h;
}

// ============================================================================================ renta
function pintarRenta() {
  const lista = E.docs.rentas.slice().sort((a, b) => (b.ejercicio || 0) - (a.ejercicio || 0) || b.id - a.id);
  let h = `<div class="herr"><b style="font-size:17px">Declaraciones de la renta</b><span class="espacio"></span>
    <button class="boton prim peque" data-nuevo="rentas">+ Nueva declaración</button></div><div class="lista rentas">`;
  if (!lista.length) h += `<div class="vacio">Esta base de datos no tiene declaraciones.</div>`;
  for (const r of lista) {
    const v = r.resultado;
    const color = v === null || v === undefined ? "var(--texto2)" : v < 0 ? "var(--verde)" : v > 0 ? "var(--rojo)" : "var(--texto)";
    const tipoEf = r.cuota_liquida !== null && r.cuota_liquida !== undefined && r.rend_trabajo ? C.pctTxt(r.cuota_liquida / r.rend_trabajo) : "—";
    const cobradoTxt = v < 0 ? (r.cobrado ? "✓ Devolución cobrada" : "Marcar como cobrada") : v > 0 ? (r.cobrado ? "✓ Pagada" : "Marcar como pagada") : "";
    h += `<div class="grupo renta toca" data-ficha="rentas" data-id="${r.id}">
      <h3><span>Ejercicio ${esc(r.ejercicio ?? "")} · ${esc(r.tipo_doc || "")}</span><span>${esc(r.estado || "")}</span></h3>
      <div class="rcab"><b style="color:${color}">${esc(D.resultadoTxt(v))}</b>
        ${cobradoTxt ? `<button class="etq ${r.cobrado ? "verde" : ""}" data-cobrar="${r.id}">${cobradoTxt}${r.cobrado && r.fecha_cobro ? " · " + D.fechaTxt(r.fecha_cobro) : ""}</button>` : ""}</div>
      <div class="rdatos">
        <div><small>Ingresos del trabajo</small>${eur(r.rend_trabajo)}</div>
        <div><small>Cuota líquida (impuesto real)</small>${eur(r.cuota_liquida)}</div>
        <div><small>Retenciones y pagos a cuenta</small>${eur(r.retenciones)}</div>
        <div><small>Tipo efectivo</small>${tipoEf}</div>
      </div>
      <div class="rpie">${esc([r.contribuyente, r.tributacion, r.fecha_doc && "documento del " + D.fechaTxt(r.fecha_doc)].filter(Boolean).join(" · "))}</div>
    </div>`;
  }
  h += `</div>`;
  $("#v-renta").innerHTML = h;
}

// ============================================================================================ estadísticas: el dibujo
function fmtSerie(d, k, i, v) {
  const f = d.formatos_etiquetas && k === "s0" && i !== null && i !== undefined ? d.formatos_etiquetas[i] : (d.formatos || {})[k];
  if (!f || f === "eur" || f === "eur_m") return eur(v);
  return D.fmtValor(f, v);
}

function numeroCorto(v, pct) {
  if (pct) return C.pctTxt(v, 0);
  const a = Math.abs(v);
  if (a >= 1e6) return `${C.numTxt(C.redondear(v / 1e6, 1))}M`;
  if (a >= 1e4) return `${C.numTxt(Math.round(v / 1e3))}k`;
  if (a >= 1e3) return `${C.numTxt(C.redondear(v / 1e3, 1))}k`;
  return C.numTxt(C.redondear(v, a < 10 ? 2 : 0));
}

function escalaBonita(min, max, n = 5) {
  if (min === max) { max = min + (min === 0 ? 1 : Math.abs(min) * 0.2); }
  const paso0 = (max - min) / n, p = Math.pow(10, Math.floor(Math.log10(paso0)));
  const paso = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= paso0) || 10 * p;
  const a = Math.floor(min / paso) * paso, b = Math.ceil(max / paso) * paso;
  const marcas = [];
  for (let x = a; x <= b + paso / 2; x += paso) marcas.push(Math.abs(x) < paso / 1e6 ? 0 : x);
  return { min: a, max: b, marcas };
}

/** SVG del diagrama (como el del programa): columnas, apiladas, barras, líneas, áreas, quesito o rosco. */
function dibujarDiagrama(d, tipo, ancho, verValores) {
  const alto = ancho < 600 ? 300 : 380;
  const tt = (txt) => ` data-tt="${esc(txt)}"`;
  const series = d.series.filter(([k]) => d.etiquetas.some((_, i) => d.valores.has(`${i}|${k}`)));
  if (!d.etiquetas.length || !series.length) {
    return `<svg viewBox="0 0 ${ancho} 160" width="100%" height="160"><text x="${ancho / 2}" y="80" text-anchor="middle" class="t2">${esc(d.etiquetas.length ? "No hay importes en ese periodo" : "Marca qué datos quieres ver (Configurar)")}</text></svg>`;
  }
  const V = (i, k) => d.valores.get(`${i}|${k}`);
  let s = `<svg viewBox="0 0 ${ancho} ${alto}" width="100%" height="${alto}" class="diag">`;
  // leyenda
  let lx = 8, ly = 14;
  const leyenda = (tipo === "quesito" || tipo === "rosco") ? [] : series;
  for (const [k, nombre, color] of leyenda) {
    const w = Math.min(ancho - 16, 22 + nombre.length * 6.4);
    if (lx + w > ancho - 8) { lx = 8; ly += 18; }
    s += d.lineas && d.lineas.has(k) || tipo === "lineas" ? `<line x1="${lx}" y1="${ly - 4}" x2="${lx + 14}" y2="${ly - 4}" stroke="${color}" stroke-width="3"/>`
      : `<rect x="${lx}" y="${ly - 10}" width="12" height="12" rx="2" fill="${color}"/>`;
    s += `<text x="${lx + 18}" y="${ly}" class="lg">${esc(nombre)}</text>`;
    lx += w + 12;
  }
  const arriba = leyenda.length ? ly + 14 : 10;
  if (tipo === "quesito" || tipo === "rosco") return s + quesito(d, series, tipo, ancho, alto, tt) + "</svg>";
  const etq = d.etiquetas, n = etq.length;
  const barrasH = tipo === "barras";
  const lineasK = new Set(tipo === "lineas" || tipo === "area" ? series.map((x) => x[0]) : [...(d.lineas || [])]);
  const cols = series.filter(([k]) => !lineasK.has(k));
  const apilar = tipo === "apiladas";
  // escala
  let vmin = 0, vmax = 0;
  for (let i = 0; i < n; i++) {
    if (apilar) {
      let pos = 0, neg = 0;
      for (const [k] of cols) { const v = V(i, k) || 0; if (v >= 0) pos += v; else neg += v; }
      vmax = Math.max(vmax, pos); vmin = Math.min(vmin, neg);
    } else for (const [k] of cols) { const v = V(i, k); if (v !== undefined) { vmax = Math.max(vmax, v); vmin = Math.min(vmin, v); } }
    for (const k of lineasK) { const v = V(i, k); if (v !== undefined) { vmax = Math.max(vmax, v); vmin = Math.min(vmin, v); } }
  }
  if (tipo === "lineas" && vmin > 0) vmin = Math.min(...series.flatMap(([k]) => etq.map((_, i) => V(i, k)).filter((v) => v !== undefined))) * 0.9;
  const esc_ = escalaBonita(vmin, vmax);
  const pct = d.pct;
  if (barrasH) {
    const izq = Math.min(170, Math.max(70, ...etq.map((e) => e.length * 6.2))) + 10, der = ancho - 14;
    const top = arriba + 4, bot = alto - 22, fila = (bot - top) / n;
    const X = (v) => izq + (v - esc_.min) / (esc_.max - esc_.min) * (der - izq);
    for (const m of esc_.marcas) s += `<line x1="${X(m)}" y1="${top}" x2="${X(m)}" y2="${bot}" class="${m === 0 ? "cero" : "rj"}"/><text x="${X(m)}" y="${bot + 14}" text-anchor="middle" class="ej">${numeroCorto(m, pct)}</text>`;
    const g = Math.max(3, Math.min(28, fila * 0.8 / Math.max(1, cols.length)));
    etq.forEach((e, i) => {
      const y0 = top + fila * i + (fila - g * cols.length) / 2;
      s += `<text x="${izq - 6}" y="${top + fila * (i + 0.5) + 4}" text-anchor="end" class="ej">${esc(e.length > 26 ? e.slice(0, 25) + "…" : e)}</text>`;
      cols.forEach(([k, nombre, color], j) => {
        const v = V(i, k);
        if (v === undefined) return;
        const c = d.colores_etiquetas && cols.length === 1 ? d.colores_etiquetas[i] : color;
        const a = X(Math.min(0, v)), b = X(Math.max(0, v));
        s += `<rect x="${a}" y="${y0 + g * j}" width="${Math.max(1, b - a)}" height="${g - 1}" fill="${c}" rx="2"${tt(`${e}\n${nombre}: ${fmtSerie(d, k, i, v)}`)}/>`;
        if (verValores || g > 14) s += `<text x="${b + 4}" y="${y0 + g * j + g / 2 + 3}" class="ej">${esc(fmtSerie(d, k, i, v).replace(/ €$/, ""))}</text>`;
      });
    });
    return s + "</svg>";
  }
  const izq = 48, der = ancho - 10, top = arriba + 6, bot = alto - 28;
  const Y = (v) => bot - (v - esc_.min) / (esc_.max - esc_.min) * (bot - top);
  for (const m of esc_.marcas) s += `<line x1="${izq}" y1="${Y(m)}" x2="${der}" y2="${Y(m)}" class="${m === 0 ? "cero" : "rj"}"/><text x="${izq - 5}" y="${Y(m) + 3}" text-anchor="end" class="ej">${numeroCorto(m, pct)}</text>`;
  const paso = (der - izq) / n;
  const cada = Math.ceil(n / Math.max(1, Math.floor((der - izq) / 46)));
  etq.forEach((e, i) => { if (i % cada === 0) s += `<text x="${izq + paso * (i + 0.5)}" y="${bot + 15}" text-anchor="middle" class="ej">${esc(e)}</text>`; });
  // columnas
  if (cols.length) {
    const hueco = paso * 0.18, anchoG = paso - 2 * hueco, w = apilar ? anchoG : anchoG / cols.length;
    etq.forEach((e, i) => {
      let pos = 0, neg = 0;
      cols.forEach(([k, nombre, color], j) => {
        const v = V(i, k);
        if (v === undefined) return;
        const c = d.colores_etiquetas && cols.length === 1 ? d.colores_etiquetas[i] : color;
        let y1, y2, x = izq + paso * i + hueco + (apilar ? 0 : w * j);
        if (apilar) { if (v >= 0) { y1 = Y(pos + v); y2 = Y(pos); pos += v; } else { y1 = Y(neg); y2 = Y(neg + v); neg += v; } }
        else { y1 = Y(Math.max(0, v)); y2 = Y(Math.min(0, v)); }
        s += `<rect x="${x}" y="${y1}" width="${Math.max(1, w - (apilar ? 0 : 1))}" height="${Math.max(0.5, y2 - y1)}" fill="${c}"${tt(`${e}\n${nombre}: ${fmtSerie(d, k, i, v)}`)}/>`;
        if ((verValores || (!apilar && w > 40)) && !apilar) s += `<text x="${x + w / 2}" y="${v >= 0 ? y1 - 3 : y2 + 10}" text-anchor="middle" class="vl">${esc(numeroCorto(v, (d.formatos || {})[k] === "pct"))}</text>`;
      });
      if (apilar && verValores && (pos || neg)) s += `<text x="${izq + paso * (i + 0.5)}" y="${Y(pos) - 3}" text-anchor="middle" class="vl">${numeroCorto(pos + neg, pct)}</text>`;
    });
  }
  // líneas (y áreas)
  for (const [k, nombre, color] of series.filter(([k]) => lineasK.has(k))) {
    const pts = etq.map((e, i) => [i, V(i, k)]).filter(([, v]) => v !== undefined);
    if (!pts.length) continue;
    const P = pts.map(([i, v]) => [izq + paso * (i + 0.5), Y(v)]);
    if (tipo === "area") s += `<path d="M${P[0][0]},${Y(Math.max(esc_.min, 0))} ${P.map((p) => `L${p[0]},${p[1]}`).join(" ")} L${P[P.length - 1][0]},${Y(Math.max(esc_.min, 0))}Z" fill="${color}" opacity=".25"/>`;
    s += `<polyline points="${P.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`;
    pts.forEach(([i, v], j) => {
      s += `<circle cx="${P[j][0]}" cy="${P[j][1]}" r="${n > 40 ? 2.5 : 4}" fill="${color}" stroke="var(--panel)" stroke-width="1.5"${tt(`${etq[i]}\n${nombre}: ${fmtSerie(d, k, i, v)}`)}/>`;
      if (verValores) s += `<text x="${P[j][0]}" y="${P[j][1] - 7}" text-anchor="middle" class="vl">${esc(numeroCorto(v, (d.formatos || {})[k] === "pct"))}</text>`;
    });
  }
  return s + "</svg>";
}

function quesito(d, series, tipo, ancho, alto, tt) {
  let trozos;
  if (d.etiquetas.length === 1) trozos = series.map(([k, n, c]) => [n, d.valores.get(`0|${k}`) || 0, c, k, 0]);
  else if (series.length === 1) {
    const k = series[0][0];
    trozos = d.etiquetas.map((e, i) => [e, d.valores.get(`${i}|${k}`) || 0, (d.colores_etiquetas || [])[i] || D.SERIE_TARTA[i % D.SERIE_TARTA.length], k, i]);
  } else trozos = series.map(([k, n, c]) => [n, d.etiquetas.reduce((s, _, i) => s + (d.valores.get(`${i}|${k}`) || 0), 0), c, k, null]);
  trozos = trozos.filter((t) => t[1] > 0).sort((a, b) => b[1] - a[1]);
  const total = trozos.reduce((s, t) => s + t[1], 0);
  if (!total) return `<text x="${ancho / 2}" y="${alto / 2}" text-anchor="middle" class="t2">Nada que repartir (sin valores positivos)</text>`;
  const estrecho = ancho < 600;
  const r = Math.min(estrecho ? ancho / 2 - 20 : alto / 2 - 20, estrecho ? 110 : 150), cx = estrecho ? ancho / 2 : r + 30, cy = estrecho ? r + 14 : alto / 2;
  let s = "", ang = -Math.PI / 2;
  for (const [nombre, v, color, k, i] of trozos) {
    const a2 = ang + v / total * Math.PI * 2;
    const grande = a2 - ang > Math.PI ? 1 : 0;
    const p = (a, rr) => `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
    const txt = `${nombre}: ${fmtSerie(d, k, i, v)} (${C.pctTxt(v / total)})`;
    s += trozos.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"${tt(txt)}/>`
      : `<path d="M${cx},${cy} L${p(ang, r)} A${r},${r} 0 ${grande} 1 ${p(a2, r)}Z" fill="${color}" stroke="var(--panel)" stroke-width="1.5"${tt(txt)}/>`;
    if (v / total > 0.06) { const am = (ang + a2) / 2; s += `<text x="${cx + r * 0.68 * Math.cos(am)}" y="${cy + r * 0.68 * Math.sin(am) + 4}" text-anchor="middle" class="pz">${Math.round(v / total * 100)}%</text>`; }
    ang = a2;
  }
  if (tipo === "rosco") s += `<circle cx="${cx}" cy="${cy}" r="${r * 0.55}" fill="var(--panel)"/><text x="${cx}" y="${cy - 2}" text-anchor="middle" class="t2">Total</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" class="tt">${esc(fmtSerie(d, trozos[0][3], trozos[0][4], total))}</text>`;
  // lista a la derecha (o debajo en el iPhone)
  const lx = estrecho ? 14 : cx + r + 30;
  let ly = estrecho ? cy + r + 30 : Math.max(20, cy - trozos.length * 10);
  for (const [nombre, v, color, k, i] of trozos.slice(0, 14)) {
    s += `<rect x="${lx}" y="${ly - 10}" width="12" height="12" rx="2" fill="${color}"/><text x="${lx + 18}" y="${ly}" class="lg">${esc(nombre.length > 34 ? nombre.slice(0, 33) + "…" : nombre)}</text>` +
      `<text x="${ancho - 12}" y="${ly}" text-anchor="end" class="lg b">${esc(fmtSerie(d, k, i, v))} · ${C.pctTxt(v / total, 0)}</text>`;
    ly += 20;
  }
  return s;
}

// ============================================================================================ estadísticas: la pantalla
function diagramas() {
  return E.docs.diagramas.slice().sort((a, b) => (a.orden || 0) - (b.orden || 0) || a.id - b.id)
    .map((x) => { let cfg; try { cfg = JSON.parse(x.config); } catch (e) { cfg = {}; } return { id: x.id, nombre: x.nombre, cfg }; });
}

function estado() {
  if (!E.dg) {
    const lista = diagramas();
    const ult = lista.find((x) => x.id === E.opc.diagrama) || lista[0];
    E.dg = ult ? { id: ult.id, nombre: ult.nombre, cfg: Object.assign({}, D.CONFIG_INICIAL, ult.cfg), cambiado: false }
      : { id: null, nombre: "Diagrama nuevo", cfg: Object.assign({}, D.CONFIG_INICIAL), cambiado: true };
  }
  return E.dg;
}

function pintarEst() {
  const dg = estado(), cfg = dg.cfg;
  const est = new D.Estadisticas(E.datos, E.docs);
  const d = est.calcular(cfg);
  E.ultimoDiag = d;
  const lista = diagramas();
  const per = cfg.periodo || { modo: "este_anio" };
  const mesInput = (x) => (x ? `${x[0]}-${String(x[1]).padStart(2, "0")}` : "");
  const [pd, ph] = est.resolverPeriodo(per);
  let h = `<div class="herr carrusel">${lista.map((x) => `<button class="chip ${x.id === dg.id ? "on" : ""}" data-dg="${x.id}">${esc(x.nombre)}</button>`).join("")}
    <button class="chip" data-est="nuevo">+ Nuevo</button></div>
    <div class="herr">
      <select class="chip" data-cfg="tipo">${D.TIPOS_DIAGRAMA.map(([k, n]) => `<option value="${k}" ${k === cfg.tipo ? "selected" : ""}>${n}</option>`).join("")}</select>
      <select class="chip" data-cfg="eje">${D.EJES.map(([k, n]) => `<option value="${k}" ${k === cfg.eje ? "selected" : ""}>${n}</option>`).join("")}</select>
      <select class="chip" data-cfg="periodo">${D.PERIODOS.map(([k, n]) => `<option value="${k}" ${k === per.modo ? "selected" : ""}>${n}</option>`).join("")}</select>
      ${per.modo === "fijo" ? `<input class="chip" type="month" data-fijo="desde" value="${mesInput(pd)}"> – <input class="chip" type="month" data-fijo="hasta" value="${mesInput(ph)}">` : ""}
      <button class="chip ${cfg.calculo === "media" ? "on" : ""}" data-cfgb="media">Media al mes</button>
      <button class="chip ${cfg.acumulado ? "on" : ""}" data-cfgb="acumulado">Acumulado</button>
      <button class="chip ${cfg.previsto !== false ? "on" : ""}" data-cfgb="previsto">Contar lo previsto</button>
      <button class="chip ${cfg.repartir !== false ? "on" : ""}" data-cfgb="repartir">Facturas por días</button>
      <button class="chip ${cfg.valores ? "on" : ""}" data-cfgb="valores">Ver importes</button>
    </div>
    <div class="panel-diag"><div class="cab-diag"><div><b>${esc(dg.nombre)}</b>${dg.cambiado ? ` <small class="sin">● sin guardar</small>` : ""}<small>${esc(d.periodo_txt || "")}</small></div>
      <div class="acc"><button class="boton peque" data-est="config">Configurar</button>
      <button class="boton peque ${dg.cambiado ? "prim" : ""}" data-est="guardar">Guardar</button><button class="boton peque" data-est="mas">⋯</button></div></div>
      <div id="lienzo-diag"></div><div id="tip" class="tip oculto"></div></div>`;
  h += tablaDiagrama(d, cfg);
  $("#v-est").innerHTML = h;
  const lz = $("#lienzo-diag");
  lz.innerHTML = dibujarDiagrama(d, cfg.tipo, Math.max(320, lz.clientWidth || 900), cfg.valores);
}

function tablaDiagrama(d, cfg) {
  if (!d.etiquetas.length || !d.series.length) return "";
  const series = d.series.filter(([k]) => d.etiquetas.some((_, i) => d.valores.has(`${i}|${k}`)));
  let h = `<div class="envoltura tabla-n"><table class="anio"><thead><tr><th class="nom"></th>${series.map(([, n, c]) => `<th><span class="punto" style="background:${c}"></span>${esc(n)}</th>`).join("")}</tr></thead><tbody>`;
  d.etiquetas.forEach((e, i) => {
    h += `<tr><td class="nom">${esc(e)}</td>${series.map(([k]) => { const v = d.valores.get(`${i}|${k}`); return `<td>${v === undefined ? "" : esc(fmtSerie(d, k, i, v))}</td>`; }).join("")}</tr>`;
  });
  if (d.etiquetas.length > 1 && !cfg.acumulado) {
    h += `<tr class="tipo"><td class="nom">${cfg.calculo === "media" ? "Media" : "Total / media"}</td>${series.map(([k]) => {
      const vs = d.etiquetas.map((_, i) => d.valores.get(`${i}|${k}`)).filter((v) => v !== undefined);
      const f = (d.formatos || {})[k];
      if (!vs.length || (d.formatos_etiquetas && new Set(d.formatos_etiquetas).size > 1)) return "<td></td>";
      const v = cfg.calculo === "media" || D.esMedia(f) ? vs.reduce((a, b) => a + b, 0) / vs.length : vs.reduce((a, b) => a + b, 0);
      return `<td>${esc(fmtSerie(d, k, null, v))}</td>`;
    }).join("")}</tr>`;
  }
  return h + `</tbody></table></div>`;
}

function cambiarCfg(fn) {
  const dg = estado();
  fn(dg.cfg);
  dg.cambiado = true;
  pintar();
}

function abrirDiagrama(id) {
  const x = diagramas().find((y) => y.id === id);
  if (!x) return;
  E.dg = { id: x.id, nombre: x.nombre, cfg: Object.assign({}, D.CONFIG_INICIAL, x.cfg), cambiado: false };
  E.opc.diagrama = x.id;
  guardarOpc();
  pintar();
}

function guardarDiagrama(comoNuevo, nombre) {
  const dg = estado();
  nombre = nombre || dg.nombre;
  const nuevo = comoNuevo || !dg.id;
  const id = nuevo ? nuevoId("diagramas") : dg.id;
  const antes = E.docs.diagramas.find((x) => x.id === id);
  const orden = antes ? antes.orden : Math.max(0, ...E.docs.diagramas.map((x) => x.orden || 0)) + 1;
  cambiarFilas(`${nuevo ? "Nuevo" : "Guardar"} diagrama: ${nombre}`, [["diagramas", id, { nombre, config: JSON.stringify(dg.cfg), orden }]]);
  Object.assign(dg, { id, nombre, cambiado: false });
  E.opc.diagrama = id;
  guardarOpc();
  pintar();
  aviso(`Guardado en «Mis diagramas»: ${nombre}`);
}

async function masDiagrama() {
  const dg = estado();
  const r = await preguntar(dg.nombre, "", [
    { texto: "Guardar como uno nuevo…", valor: "como" }, ...(dg.id ? [{ texto: "Cambiar el nombre…", valor: "nombre" }, { texto: "Borrar este diagrama", valor: "borrar", peligro: true }] : []),
    { texto: "Volver", valor: null }]);
  if (r === "como" || r === "nombre") {
    const nombre = prompt("Nombre del diagrama", r === "como" ? `${dg.nombre} (copia)` : dg.nombre);
    if (!nombre || !nombre.trim()) return;
    if (r === "como") guardarDiagrama(true, nombre.trim());
    else {
      const fila = E.docs.diagramas.find((x) => x.id === dg.id);
      cambiarFilas(`Cambiar nombre: ${nombre.trim()}`, [["diagramas", dg.id, Object.assign({}, fila, { nombre: nombre.trim() })]]);
      dg.nombre = nombre.trim();
      pintar();
    }
  }
  if (r === "borrar") {
    const s = await preguntar("Borrar diagrama", `<p>¿Borrar «${esc(dg.nombre)}»? Los datos no se tocan: solo se quita el diagrama.</p>`,
      [{ texto: "Cancelar", valor: null }, { texto: "Borrar", valor: "si", peligro: true }]);
    if (s !== "si") return;
    cambiarFilas(`Borrar diagrama: ${dg.nombre}`, [["diagramas", dg.id, null]]);
    E.dg = null;
    E.opc.diagrama = null;
    pintar();
  }
}

// ---- configurador: qué datos, en qué orden, columna o línea
const CF = { cfg: null, nombre: "", buscar: "" };

function abrirConfigurador(nuevo) {
  const dg = estado();
  CF.cfg = JSON.parse(JSON.stringify(nuevo ? Object.assign({}, D.CONFIG_INICIAL, { datos: [] }) : dg.cfg));
  CF.nuevo = !!nuevo;
  CF.nombre = nuevo ? "" : dg.nombre;
  CF.buscar = "";
  $("#c-nombre").value = CF.nombre;
  $("#c-buscar").value = "";
  pintarConfigurador();
  $("#configurador").showModal();
}

function pintarConfigurador() {
  const est = new D.Estadisticas(E.datos, E.docs);
  const marcados = new Set(CF.cfg.datos.map((x) => `${x[0]}|${x[1]}`));
  const q = C.quitarAcentos(CF.buscar).toLowerCase();
  let h = "";
  for (const [titulo, items] of est.catalogo()) {
    const vis = items.filter(([, n]) => !q || C.quitarAcentos(`${titulo} ${n}`).toLowerCase().includes(q));
    if (!vis.length) continue;
    const alguno = vis.some(([it]) => marcados.has(`${it[0]}|${it[1]}`));
    h += `<details ${q || alguno || titulo === "Totales" ? "open" : ""}><summary>${alguno ? "● " : ""}${esc(titulo)}</summary>`;
    for (const [it, n] of vis) {
      const k = `${it[0]}|${it[1]}`;
      h += `<label class="op"><input type="checkbox" data-it='${esc(JSON.stringify(it))}' ${marcados.has(k) ? "checked" : ""}> ${esc(n)}</label>`;
    }
    h += `</details>`;
  }
  $("#c-catalogo").innerHTML = h || `<div class="vacio">Nada con «${esc(CF.buscar)}»</div>`;
  const lineas = new Set((CF.cfg.como_linea || []).map((x) => `${x[0]}|${x[1]}`));
  $("#c-elegidos").innerHTML = CF.cfg.datos.length ? CF.cfg.datos.map((x, i) => {
    const info = est.describir([x[0], x[1]]);
    const k = `${x[0]}|${x[1]}`;
    return `<div class="el"><span class="bola" style="background:${(CF.cfg.colores || {})[k] || (info ? info[1] : "#999")}"></span><span class="nm">${esc(info ? info[0] : "(ya no existe)")}</span>
      <button class="mini" data-cf="sube" data-i="${i}" ${i ? "" : "disabled"}>▲</button><button class="mini" data-cf="baja" data-i="${i}" ${i < CF.cfg.datos.length - 1 ? "" : "disabled"}>▼</button>
      <button class="mini ${lineas.has(k) ? "on" : ""}" data-cf="linea" data-i="${i}">${lineas.has(k) ? "línea" : "columna"}</button><button class="mini" data-cf="quita" data-i="${i}">✕</button></div>`;
  }).join("") : `<div class="vacio" style="padding:12px">Marca a la izquierda lo que quieres ver.</div>`;
  $("#c-auto").textContent = est.tituloAuto(CF.cfg);
}

function terminarConfigurador(guardar) {
  if (!CF.cfg.datos.length) return aviso("Marca antes qué datos quieres ver");
  const est = new D.Estadisticas(E.datos, E.docs);
  const nombre = $("#c-nombre").value.trim() || est.tituloAuto(CF.cfg);
  if (CF.nuevo) E.dg = { id: null, nombre, cfg: CF.cfg, cambiado: true };
  else Object.assign(estado(), { cfg: CF.cfg, nombre, cambiado: true });
  $("#configurador").close();
  if (guardar) guardarDiagrama(false, nombre);
  else pintar();
}

// ============================================================================================ eventos de estas pantallas
function eventosVistas() {
  const vista = $("#vista");
  vista.addEventListener("click", (e) => {
    if (!E.datos) return;
    const t = e.target.closest("[data-pagar],[data-cobrar],[data-ficha],[data-nuevo],[data-factipo],[data-nomanio],[data-dg],[data-est],[data-cfgb],button[data-fac]");
    if (!t) {
      if (!e.target.closest("[data-tt]")) $("#tip")?.classList.add("oculto");
      return;
    }
    if (t.dataset.pagar) {
      e.stopPropagation();
      const f = E.docs.facturas.find((x) => x.id === Number(t.dataset.pagar));
      cambiarFilas(`Pagada: ${f.proveedor || ""}`, [["facturas", f.id, Object.assign({}, f, { pagada: 1 })]]);
      pintar();
      aviso("Marcada como pagada");
    } else if (t.dataset.cobrar) {
      e.stopPropagation();
      const r = E.docs.rentas.find((x) => x.id === Number(t.dataset.cobrar));
      const hoy = new Date().toISOString().slice(0, 10);
      cambiarFilas(`Renta ${r.ejercicio}: ${r.cobrado ? "no cobrada" : "cobrada"}`, [["rentas", r.id, Object.assign({}, r, { cobrado: r.cobrado ? 0 : 1, fecha_cobro: r.cobrado ? r.fecha_cobro : (r.fecha_cobro || hoy) })]]);
      pintar();
    } else if (t.dataset.ficha) abrirFicha(t.dataset.ficha, Number(t.dataset.id));
    else if (t.dataset.nuevo) {
      const hoy = new Date();
      const plantillas = { facturas: { pagada: 1, tipo: E.opc.fac?.tipo !== "todos" ? E.opc.fac?.tipo : "", fecha: hoy.toISOString().slice(0, 10) },
        nominas: { tipo: "mensual", periodo: `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`, empresa: E.docs.nominas[0]?.empresa, titular: E.docs.nominas[0]?.titular },
        rentas: { ejercicio: hoy.getFullYear() - 1, tipo_doc: "Declaración", estado: "Presentada", contribuyente: E.docs.rentas[0]?.contribuyente } };
      abrirFicha(t.dataset.nuevo, null, plantillas[t.dataset.nuevo]);
    } else if (t.dataset.factipo) { E.opc.fac.tipo = t.dataset.factipo; guardarOpc(); pintar(); }
    else if (t.dataset.fac === "sinPagar") { E.opc.fac.sinPagar = !E.opc.fac.sinPagar; guardarOpc(); pintar(); }
    else if (t.dataset.nomanio) { E.opc.nom.anio = t.dataset.nomanio === "todos" ? "todos" : Number(t.dataset.nomanio); guardarOpc(); pintar(); }
    else if (t.dataset.dg) {
      const id = Number(t.dataset.dg);
      if (E.dg && E.dg.cambiado && E.dg.id !== id) {
        preguntar("Cambios sin guardar", "<p>Este diagrama tiene cambios sin guardar.</p>", [{ texto: "Guardar", valor: "g", prim: true }, { texto: "Descartar", valor: "d" }, { texto: "Volver", valor: null }])
          .then((r) => { if (r === "g") guardarDiagrama(false); if (r) abrirDiagrama(id); });
      } else abrirDiagrama(id);
    } else if (t.dataset.est === "nuevo") abrirConfigurador(true);
    else if (t.dataset.est === "config") abrirConfigurador(false);
    else if (t.dataset.est === "guardar") {
      if (!estado().id) { const n = prompt("Nombre del diagrama", estado().nombre); if (n && n.trim()) guardarDiagrama(false, n.trim()); }
      else guardarDiagrama(false);
    } else if (t.dataset.est === "mas") masDiagrama();
    else if (t.dataset.cfgb) {
      const k = t.dataset.cfgb;
      cambiarCfg((c) => {
        if (k === "media") c.calculo = c.calculo === "media" ? "suma" : "media";
        else if (k === "previsto" || k === "repartir") c[k] = c[k] === false;
        else c[k] = !c[k];
      });
    }
  });
  vista.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.fac === "anio") { E.opc.fac.anio = t.value === "todos" ? "todos" : Number(t.value); guardarOpc(); pintar(); }
    else if (t.dataset.cfg === "tipo") cambiarCfg((c) => { c.tipo = t.value; if (!["columnas", "apiladas"].includes(c.tipo)) c.como_linea = []; if (["quesito", "rosco"].includes(c.tipo) && c.datos.length > 1 && c.eje !== "elementos") c.eje = "elementos"; });
    else if (t.dataset.cfg === "eje") cambiarCfg((c) => { c.eje = t.value; });
    else if (t.dataset.cfg === "periodo") cambiarCfg((c) => {
      const est = new D.Estadisticas(E.datos, E.docs);
      const [d, h] = est.resolverPeriodo(c.periodo);
      c.periodo = t.value === "fijo" ? { modo: "fijo", desde: d, hasta: h } : { modo: t.value };
    });
    else if (t.dataset.fijo) cambiarCfg((c) => {
      const m = /^(\d{4})-(\d{2})$/.exec(t.value);
      if (m) c.periodo = Object.assign({ modo: "fijo" }, c.periodo, { [t.dataset.fijo]: [Number(m[1]), Number(m[2])] });
    });
  });
  vista.addEventListener("input", (e) => {
    if (e.target.dataset.fac === "buscar") {
      E.opc.fac.buscar = e.target.value;
      clearTimeout(E._tb);
      E._tb = setTimeout(() => {
        const pos = e.target.selectionStart;
        pintar();
        const i = $("#v-facturas input.buscar");
        if (i) { i.focus(); i.setSelectionRange(pos, pos); }
      }, 250);
    }
  });
  // valor al tocar el diagrama
  vista.addEventListener("click", (e) => {
    const m = e.target.closest("[data-tt]");
    const tip = $("#tip");
    if (!m || !tip) return;
    tip.textContent = m.dataset.tt;
    const caja = $(".panel-diag").getBoundingClientRect();
    tip.style.left = `${Math.min(caja.width - 220, Math.max(6, e.clientX - caja.left - 100))}px`;
    tip.style.top = `${Math.max(6, e.clientY - caja.top - 64)}px`;
    tip.classList.remove("oculto");
  });
  window.addEventListener("resize", () => { if (E.vista === "est") pintar(); });
  // ficha
  $("#f-guardar").onclick = guardarFicha;
  $("#f-cancelar").onclick = () => $("#ficha").close();
  $("#f-borrar").onclick = borrarFicha;
  // configurador
  $("#c-buscar").addEventListener("input", (e) => { CF.buscar = e.target.value; pintarConfigurador(); });
  $("#c-catalogo").addEventListener("change", (e) => {
    const it = JSON.parse(e.target.dataset.it || "null");
    if (!it) return;
    const k = `${it[0]}|${it[1]}`;
    if (e.target.checked) CF.cfg.datos.push(it);
    else {
      CF.cfg.datos = CF.cfg.datos.filter((x) => `${x[0]}|${x[1]}` !== k);
      CF.cfg.como_linea = (CF.cfg.como_linea || []).filter((x) => `${x[0]}|${x[1]}` !== k);
    }
    pintarConfigurador();
  });
  $("#c-elegidos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cf]");
    if (!b) return;
    const i = Number(b.dataset.i), d = CF.cfg.datos;
    const k = `${d[i][0]}|${d[i][1]}`;
    if (b.dataset.cf === "sube") [d[i - 1], d[i]] = [d[i], d[i - 1]];
    if (b.dataset.cf === "baja") [d[i + 1], d[i]] = [d[i], d[i + 1]];
    if (b.dataset.cf === "quita") { d.splice(i, 1); CF.cfg.como_linea = (CF.cfg.como_linea || []).filter((x) => `${x[0]}|${x[1]}` !== k); }
    if (b.dataset.cf === "linea") {
      const l = (CF.cfg.como_linea || []).filter((x) => `${x[0]}|${x[1]}` !== k);
      if (l.length === (CF.cfg.como_linea || []).length) { l.push(d[i]); if (!["columnas", "apiladas"].includes(CF.cfg.tipo)) CF.cfg.tipo = "columnas"; }
      CF.cfg.como_linea = l;
    }
    pintarConfigurador();
  });
  $("#c-cancelar").onclick = () => $("#configurador").close();
  $("#c-ver").onclick = () => terminarConfigurador(false);
  $("#c-guardar").onclick = () => terminarConfigurador(true);
}
