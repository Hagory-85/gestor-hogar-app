/* JD - Gestor Hogar para iPad/iPhone — facturas, nóminas, renta y estadísticas.
 * Las mismas tablas, campos y cálculos que motor.py y estadisticas.py del programa del PC. */
(function (raiz) {
  "use strict";
  const C = raiz.Conta || (typeof require !== "undefined" ? require("./conta.js") : null);

  // ============================================================================================ tablas y campos
  const TIPOS = [["luz", "Luz", "kWh", "#F2A93B"], ["gas", "Gas", "kWh", "#E5603B"], ["agua", "Agua", "m³", "#3A9AD9"],
    ["telefono", "Teléfono e internet", "", "#8064A2"], ["otros", "Otros", "", "#8E9AAB"]];
  const NOMBRE_TIPO = Object.fromEntries(TIPOS.map((t) => [t[0], t[1]]));
  const UNIDAD_TIPO = Object.fromEntries(TIPOS.map((t) => [t[0], t[2]]));
  const COLOR_TIPO = Object.fromEntries(TIPOS.map((t) => [t[0], t[3]]));
  const TIPOS_NOMINA = [["mensual", "Mensual"], ["extra", "Paga extra"], ["atrasos", "Atrasos"], ["finiquito", "Finiquito"],
    ["otra", "Otra"]];
  const NOMBRE_TIPO_NOMINA = Object.fromEntries(TIPOS_NOMINA);
  const OPC_RENTA = { tributacion: ["Individual", "Conjunta"], tipo_doc: ["Declaración", "Borrador", "Datos fiscales"],
    estado: ["Presentada", "Pendiente de confirmar", "Pendiente de presentar", "Rectificada"] };

  // [campo, etiqueta, tipo] como en el PC (txt, num, int, fecha, bool, json); «mes» = aaaa-mm
  const CAMPOS = {
    facturas: [["tipo", "Tipo", "txt"], ["proveedor", "Compañía", "txt"], ["numero", "Nº de factura", "txt"],
      ["fecha", "Fecha de factura", "fecha"], ["fecha_cargo", "Fecha de cargo", "fecha"], ["desde", "Periodo desde", "fecha"],
      ["hasta", "Periodo hasta", "fecha"], ["dias", "Días", "int"], ["consumo", "Consumo", "num"], ["unidad", "Unidad", "txt"],
      ["consumo2", "Otro dato de consumo", "num"], ["unidad2", "Unidad (otro dato)", "txt"], ["base", "Base imponible", "num"],
      ["iva", "IVA", "num"], ["total", "Total factura", "num"], ["a_pagar", "Importe pagado", "num"],
      ["contrato", "CUPS / contrato", "txt"], ["titular", "Titular", "txt"], ["extra", "Tarifa / otros datos", "txt"],
      ["comentario", "Comentario", "txt"], ["pagada", "Pagada", "bool"], ["documento", "Solo documento (sin datos obligatorios)", "bool"],
      ["archivo", "Archivo PDF", "txt"], ["hash", "Huella del PDF", "txt"], ["desglose", "Desglose", "json"],
      ["lector", "Leída con", "txt"], ["alta", "Añadida el", "txt"]],
    nominas: [["empresa", "Empresa", "txt"], ["cif", "CIF empresa", "txt"], ["titular", "Trabajador/a", "txt"],
      ["nif", "NIF", "txt"], ["periodo", "Mes", "mes"], ["tipo", "Tipo", "txt"], ["fecha_abono", "Fecha de abono", "fecha"],
      ["dias", "Días", "int"], ["devengos", "Total devengado (bruto)", "num"], ["deducciones", "Total deducciones", "num"],
      ["liquido", "Líquido (neto)", "num"], ["irpf", "Retención IRPF", "num"], ["irpf_pct", "% IRPF", "num"],
      ["base_irpf", "Base IRPF", "num"], ["seg_social", "Seguridad Social (trabajador)", "num"],
      ["otras_ded", "Otras deducciones", "num"], ["base_cot", "Base de cotización", "num"],
      ["cuota_empresa", "Seg. Social a cargo de la empresa", "num"], ["comentario", "Comentario", "txt"],
      ["documento", "Solo documento (sin datos obligatorios)", "bool"], ["archivo", "Archivo PDF", "txt"],
      ["hash", "Huella del PDF", "txt"], ["desglose", "Conceptos", "json"], ["lector", "Leída con", "txt"],
      ["alta", "Añadida el", "txt"]],
    rentas: [["nombre_doc", "Documento", "txt"], ["ejercicio", "Ejercicio", "int"], ["contribuyente", "Contribuyente", "txt"],
      ["nif", "NIF", "txt"], ["tributacion", "Tributación", "txt"], ["tipo_doc", "Tipo de documento", "txt"],
      ["estado", "Estado", "txt"], ["fecha_doc", "Fecha del documento", "fecha"], ["referencia", "Referencia", "txt"],
      ["justificante", "Nº de justificante", "txt"], ["csv", "Código seguro de verificación", "txt"],
      ["comunidad", "Comunidad autónoma", "txt"], ["familia", "Situación familiar", "txt"],
      ["rend_trabajo", "Ingresos del trabajo", "num"], ["gastos_trabajo", "Gastos deducibles del trabajo", "num"],
      ["rend_neto", "Rendimiento neto del trabajo", "num"], ["rend_neto_reducido", "Rendimiento neto reducido", "num"],
      ["base_general", "Base imponible general", "num"], ["base_ahorro", "Base imponible del ahorro", "num"],
      ["base_liq_general", "Base liquidable general", "num"], ["base_liq_ahorro", "Base liquidable del ahorro", "num"],
      ["minimo", "Mínimo personal y familiar", "num"], ["cuota_integra", "Cuota íntegra", "num"],
      ["deducciones", "Deducciones", "num"], ["cuota_liquida", "Cuota líquida", "num"],
      ["cuota_resultante", "Cuota resultante", "num"], ["retenciones", "Retenciones y pagos a cuenta", "num"],
      ["cuota_diferencial", "Cuota diferencial", "num"], ["resultado", "Resultado (− devolver / + ingresar)", "num"],
      ["cobrado", "Devolución cobrada / pago hecho", "bool"], ["fecha_cobro", "Fecha de cobro o pago", "fecha"],
      ["comentario", "Comentario", "txt"], ["casillas", "Casillas", "json"], ["pagadores", "Pagadores", "json"],
      ["documento", "Solo documento (sin datos obligatorios)", "bool"], ["archivo", "Archivo PDF", "txt"],
      ["hash", "Huella del PDF", "txt"], ["lector", "Leída con", "txt"], ["alta", "Añadida el", "txt"]],
  };
  // los que no se tocan a mano en la ficha
  const SOLO_INFO = new Set(["archivo", "hash", "desglose", "lector", "alta", "casillas", "pagadores"]);
  const SQL_TIPO = { txt: "TEXT", num: "REAL", int: "INTEGER", fecha: "TEXT", bool: "INTEGER", json: "TEXT", mes: "TEXT" };

  /** Crea las tablas y columnas que falten (como el programa del PC). */
  function prepararDocs(db) {
    for (const [tabla, campos] of Object.entries(CAMPOS)) {
      db.exec(`CREATE TABLE IF NOT EXISTS ${tabla} (id INTEGER PRIMARY KEY AUTOINCREMENT, ` +
        campos.map(([c, , t]) => `${c} ${SQL_TIPO[t]}`).join(", ") + ")");
      const hay = new Set(C.filas(db, `PRAGMA table_info(${tabla})`).map((f) => f.name));
      for (const [c, , t] of campos) if (!hay.has(c)) db.run(`ALTER TABLE ${tabla} ADD COLUMN ${c} ${SQL_TIPO[t]}`);
    }
    db.exec(`CREATE TABLE IF NOT EXISTS diagramas (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
      config TEXT NOT NULL, orden INTEGER)`);
    db.exec("CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT)");
  }

  function leerDocs(db) {
    const t = {};
    for (const n of ["facturas", "nominas", "rentas", "diagramas"]) {
      try { t[n] = C.filas(db, `SELECT * FROM ${n}`); } catch (e) { t[n] = []; }
    }
    return t;
  }

  function json(x) {
    if (Array.isArray(x)) return x;
    try { return JSON.parse(x || "[]") || []; } catch (e) { return []; }
  }

  // ============================================================================================ fechas e importes
  function aFecha(x) {
    if (!x) return null;
    const s = String(x).trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
    if (m) {
      const a = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      return new Date(Date.UTC(a, +m[2] - 1, +m[1]));
    }
    return null;
  }
  const DIA = 86400000;
  const fechaTxt = (x) => {
    const f = aFecha(x);
    return f ? `${String(f.getUTCDate()).padStart(2, "0")}/${String(f.getUTCMonth() + 1).padStart(2, "0")}/${f.getUTCFullYear()}` : "";
  };
  const iso = (f) => f.toISOString().slice(0, 10);
  const periodoTxt = (p) => {
    const m = /^(\d{4})-(\d{2})$/.exec(p || "");
    return m ? `${C.MESES[+m[2] - 1]} ${m[1]}` : (p || "");
  };

  function gasto(f, valor = "pagado") {
    if (valor === "total") return f.total ?? f.a_pagar ?? null;
    return f.a_pagar ?? f.total ?? null;
  }

  /** [primer día, nº de días] del periodo de una factura (como motor.periodo). */
  function periodo(f) {
    const d = aFecha(f.desde), h = aFecha(f.hasta);
    let dias = f.dias;
    if (d && !dias && h) dias = Math.round((h - d) / DIA) + 1;
    if (d && dias && dias > 0) return [d, Math.trunc(dias)];
    return [aFecha(f.fecha) || h || d, 1];
  }

  function resultadoTxt(v) {
    if (v === null || v === undefined) return "—";
    const s = C.euros(Math.abs(v));
    return v < 0 ? `A devolver ${s}` : v > 0 ? `A ingresar ${s}` : "Cero";
  }

  /** Huecos sin factura (más de 5 días) entre facturas seguidas de la misma compañía y tipo. */
  function huecos(facturas) {
    const grupos = new Map();
    for (const f of facturas) {
      const d = aFecha(f.desde), h = aFecha(f.hasta);
      if (!d || !h) continue;
      const k = `${f.tipo}|${f.proveedor}`;
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push([d, h]);
    }
    const avisos = [];
    for (const [k, per] of grupos) {
      const [t, p] = k.split("|");
      per.sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < per.length; i++) {
        const h1 = per[i - 1][1], d2 = per[i][0];
        if ((d2 - h1) / DIA > 5) {
          avisos.push(`${NOMBRE_TIPO[t] || t} · ${p}: sin factura del ${fechaTxt(iso(new Date(+h1 + DIA)))} al ${fechaTxt(iso(new Date(+d2 - DIA)))}`);
        }
      }
    }
    return avisos;
  }

  function huecosNominas(lista) {
    const grupos = new Map();
    for (const n of lista) {
      if ((n.tipo || "mensual") !== "mensual" || !/^\d{4}-\d{2}$/.test(n.periodo || "")) continue;
      const k = `${n.empresa || ""}|${n.titular || ""}`;
      if (!grupos.has(k)) grupos.set(k, new Set());
      grupos.get(k).add(n.periodo);
    }
    const avisos = [];
    for (const [k, meses] of grupos) {
      if (meses.size < 2) continue;
      const orden = [...meses].sort();
      let [a, m] = orden[0].split("-").map(Number);
      const fin = orden[orden.length - 1], faltan = [];
      while (`${a}-${String(m).padStart(2, "0")}` < fin) {
        const p = `${a}-${String(m).padStart(2, "0")}`;
        if (!meses.has(p)) faltan.push(periodoTxt(p).toLowerCase());
        if (++m === 13) { a++; m = 1; }
      }
      if (faltan.length) avisos.push(`Nómina de ${k.split("|")[0] || "la empresa"}: falta ${faltan.slice(0, 6).join(", ")}${faltan.length > 6 ? "…" : ""}`);
    }
    return avisos;
  }

  // ============================================================================================ estadísticas
  const EJES = [["meses", "Mes a mes"], ["trimestres", "Por trimestres"], ["anios", "Por años"],
    ["mes_del_anio", "Meses comparando años (ene → dic)"], ["elementos", "Solo el total de cada cosa"]];
  const PERIODOS = [["este_anio", "Este año"], ["anio_pasado", "El año pasado"], ["ult12", "Últimos 12 meses"], ["todo", "Todo"],
    ["fijo", "Desde… hasta…"]];
  const TIPOS_DIAGRAMA = [["columnas", "Columnas"], ["apiladas", "Columnas apiladas"], ["barras", "Barras horizontales"],
    ["lineas", "Líneas"], ["area", "Áreas"], ["quesito", "Quesito"], ["rosco", "Rosco"]];
  const TOTALES = [["ingreso", "Ingresos", "#3E9B4F"], ["gasto", "Gastos", "#E5603B"], ["ahorro", "Ahorro", "#2A7FD4"],
    ["resultado", "Resultado (ingresos − gastos − ahorro)", "#7E57C2"]];
  const VALORES_FACTURA = [["pagado", "Importe pagado", "eur"], ["total", "Total factura", "eur"], ["consumo", "Consumo", "u"],
    ["eur_dia", "Gasto por día", "eur_m"], ["eur_mes", "Gasto al mes", "eur_m"], ["eur_unidad", "Precio medio", "eur_u"],
    ["n", "Nº de facturas", "num"]];
  const VALORES_NOMINA = [["liquido", "Neto cobrado", "#2E8B3E"], ["devengos", "Bruto", "#2A5CA8"], ["irpf", "IRPF", "#C0504D"],
    ["seg_social", "Seguridad Social", "#4F81BD"], ["otras_ded", "Otras deducciones", "#9AA3AE"],
    ["cuota_empresa", "S. Social de la empresa", "#F2A93B"], ["n", "Nº de nóminas", "#7D8694"]];
  const VALORES_RENTA = [["resultado", "Resultado (− devolver / + ingresar)", "#7E57C2", "eur"],
    ["cuota_liquida", "Cuota líquida (impuesto real)", "#C0504D", "eur"], ["retenciones", "Retenciones y pagos a cuenta", "#4F81BD", "eur"],
    ["rend_trabajo", "Ingresos del trabajo", "#2A5CA8", "eur"], ["tipo_efectivo", "Tipo efectivo", "#F2A93B", "pct"]];
  const SERIE_TARTA = ["#FDBF63", "#5B9BD5", "#70AD47", "#ED7D31", "#A5A5A5", "#FFC000", "#4472C4", "#9E480E", "#264478",
    "#43682B", "#7F6000", "#C55A11", "#8064A2", "#4BACC6"];
  const CONFIG_INICIAL = { tipo: "columnas", datos: [["t", "ingreso"], ["t", "gasto"], ["t", "ahorro"]], eje: "meses",
    periodo: { modo: "este_anio" }, calculo: "suma", acumulado: false, previsto: true, valores: false, repartir: true };

  class Cociente {
    constructor(num = 0, den = 0, k = 1) { this.num = num; this.den = den; this.k = k; }
    mas(o) { return new Cociente(this.num + o.num, this.den + o.den, this.num || this.den ? this.k : o.k); }
    valor() { return this.den ? this.num / this.den * this.k : null; }
  }
  const val = (x) => (x instanceof Cociente ? x.valor() : x);

  function fmtValor(formato, v) {
    if (v === null || v === undefined) return "";
    formato = formato || "eur";
    if (formato === "pct") return C.pctTxt(v);
    if (formato.startsWith("eur_u")) {
      const u = formato.includes(":") ? formato.split(":")[1] : "";
      return `${C.numTxt(C.redondear(v, 4), 4)} €${u ? "/" + u : ""}`;
    }
    if (formato.startsWith("u")) {
      const u = formato.includes(":") ? formato.split(":")[1] : "";
      return `${C.numTxt(C.redondear(v, 1), 1)} ${u}`.trim();
    }
    if (formato === "num") return C.numTxt(C.redondear(v, 2));
    return C.importeTxt(v);
  }
  const esMedia = (f) => ["pct", "eur_m"].includes(f || "") || (f || "").startsWith("eur_u");

  function mezclar(c1, c2, a) {
    const p = (c, i) => parseInt(c.slice(i, i + 2), 16);
    if (!/^#[0-9a-f]{6}$/i.test(c1 || "")) return c1;
    a = Math.max(0, Math.min(1, a));
    const h = (i) => Math.round(p(c1, i) + (p(c2, i) - p(c1, i)) * a).toString(16).padStart(2, "0").toUpperCase();
    return `#${h(1)}${h(3)}${h(5)}`;
  }

  class Estadisticas {
    /** datos: Conta.Datos; docs: {facturas, nominas, rentas}. */
    constructor(datos, docs) { this.datos = datos; this.doc = docs; }

    trozosFactura(f, repartir) {
      const [inicio, dias] = periodo(f);
      if (!repartir || !inicio || dias <= 1) {
        const fe = aFecha(f.fecha) || inicio;
        return fe ? [[[fe.getUTCFullYear(), fe.getUTCMonth() + 1], 1, dias]] : [];
      }
      const out = [];
      let dia = inicio, quedan = dias;
      while (quedan > 0) {
        const fin = new Date(Date.UTC(dia.getUTCFullYear(), dia.getUTCMonth() + 1, 0));
        const n = Math.min(quedan, Math.round((fin - dia) / DIA) + 1);
        out.push([[dia.getUTCFullYear(), dia.getUTCMonth() + 1], n / dias, n]);
        quedan -= n;
        dia = new Date(+fin + DIA);
      }
      return out;
    }

    serieFacturas(ident, repartir) {
      const i = ident.lastIndexOf("|");
      const filtro = ident.slice(0, i), valor = ident.slice(i + 1);
      const pasa = filtro.startsWith("t:") ? (f) => (f.tipo || "otros") === filtro.slice(2)
        : filtro.startsWith("p:") ? (f) => (f.proveedor || "") === filtro.slice(2) : () => true;
      const ratio = !["pagado", "total", "consumo", "n"].includes(valor);
      const out = new Map();
      const sumar = (k, v) => out.set(k, ratio ? (out.get(k) || new Cociente()).mas(v) : (out.get(k) || 0) + v);
      for (const f of this.doc.facturas) {
        if (!pasa(f)) continue;
        const consumo = f.consumo || 0;
        for (const [[a, m], parte, dias] of this.trozosFactura(f, repartir)) {
          const k = `${a}|${m}`;
          if (valor === "pagado" || valor === "total") sumar(k, (gasto(f, valor) || 0) * parte);
          else if (valor === "consumo") { if (consumo) sumar(k, consumo * parte); }
          else if (valor === "n") sumar(k, parte);
          else if (valor === "eur_dia" || valor === "eur_mes") sumar(k, new Cociente((gasto(f, "pagado") || 0) * parte, dias, valor === "eur_mes" ? 30 : 1));
          else if (valor === "eur_unidad" && consumo) sumar(k, new Cociente((gasto(f, "total") || 0) * parte, consumo * parte));
        }
      }
      for (const [k, v] of out) if (v instanceof Cociente && !v.den) out.delete(k);
      return out;
    }

    serieNominas(ident) {
      const i = ident.lastIndexOf("|");
      const filtro = ident.slice(0, i), parte = ident.slice(i + 1);
      const out = new Map();
      for (const n of this.doc.nominas) {
        if (filtro.startsWith("e:") && (n.empresa || "") !== filtro.slice(2)) continue;
        const m = /^(\d{4})-(\d{2})$/.exec(n.periodo || "");
        if (!m) continue;
        const k = `${+m[1]}|${+m[2]}`;
        out.set(k, (out.get(k) || 0) + (parte === "n" ? 1 : (n[parte] || 0)));
      }
      return out;
    }

    serieRenta(campo) {
      const out = new Map();
      for (const r of this.doc.rentas) {
        const a = parseInt(r.ejercicio, 10);
        if (!a) continue;
        const k = `${a}|12`;
        if (campo === "tipo_efectivo") {
          if (r.cuota_liquida !== null && r.cuota_liquida !== undefined && r.rend_trabajo) {
            out.set(k, (out.get(k) || new Cociente()).mas(new Cociente(r.cuota_liquida, r.rend_trabajo)));
          }
        } else if (r[campo] !== null && r[campo] !== undefined) out.set(k, (out.get(k) || 0) + r[campo]);
      }
      return out;
    }

    serieMensual(ids, previsto) {
      const out = new Map();
      for (const f of this.datos.celdas.values()) {
        if (f.importe === null || f.importe === undefined || !ids.has(f.concepto_id)) continue;
        if (!previsto && f.estado === "previsto") continue;
        const k = `${f.anio}|${f.mes}`;
        out.set(k, (out.get(k) || 0) + f.importe);
      }
      return out;
    }

    mesesConDatos() {
      const s = new Set();
      for (const f of this.datos.celdas.values()) {
        const c = this.datos.concepto(f.concepto_id);
        if (c && c.tipo !== C.TIPO_CUENTA) s.add(`${f.anio}|${f.mes}`);
      }
      for (const f of this.doc.facturas) for (const [[a, m]] of this.trozosFactura(f, true)) s.add(`${a}|${m}`);
      for (const n of this.doc.nominas) {
        const m = /^(\d{4})-(\d{2})$/.exec(n.periodo || "");
        if (m) s.add(`${+m[1]}|${+m[2]}`);
      }
      return s;
    }

    resolverPeriodo(p) {
      const hoy = new Date(), a = hoy.getFullYear(), m = hoy.getMonth() + 1;
      const modo = (p || {}).modo || "este_anio";
      if (modo === "anio_pasado") return [[a - 1, 1], [a - 1, 12]];
      if (modo === "ult12") { const n = a * 12 + m - 1 - 11; return [[Math.floor(n / 12), n % 12 + 1], [a, m]]; }
      if (modo === "todo") {
        const ms = [...this.mesesConDatos()].map((k) => k.split("|").map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        return ms.length ? [ms[0], ms[ms.length - 1]] : [[a, 1], [a, 12]];
      }
      if (modo === "fijo" && p.desde && p.hasta) {
        const d = p.desde, h = p.hasta;
        return (d[0] * 12 + d[1]) <= (h[0] * 12 + h[1]) ? [d, h] : [h, d];
      }
      return [[a, 1], [a, 12]];
    }

    describir(item) {
      const [kind, ident] = item;
      if (kind === "f") {
        const i = String(ident).lastIndexOf("|");
        if (i < 0) return null;
        const filtro = ident.slice(0, i), valor = ident.slice(i + 1);
        const vf = VALORES_FACTURA.find((x) => x[0] === valor);
        if (!vf) return null;
        let [, nombreV, formato] = vf;
        const u = filtro.startsWith("t:") ? UNIDAD_TIPO[filtro.slice(2)] || "" : "";
        if (formato === "u" || formato === "eur_u") {
          nombreV += formato === "u" ? ` (${u})` : ` (€/${u})`;
          formato = `${formato}:${u}`;
        }
        if (filtro.startsWith("t:")) return [`${NOMBRE_TIPO[filtro.slice(2)] || filtro.slice(2)} · ${nombreV}`, COLOR_TIPO[filtro.slice(2)] || "#8E9AAB", formato];
        if (filtro.startsWith("p:")) return [`${filtro.slice(2)} · ${nombreV}`, "#5B9BD5", formato];
        return [`Facturas · ${nombreV}`, "#2A5CA8", formato];
      }
      if (kind === "n") {
        const i = String(ident).lastIndexOf("|");
        if (i < 0) return null;
        const filtro = ident.slice(0, i), parte = ident.slice(i + 1);
        const vn = VALORES_NOMINA.find((x) => x[0] === parte);
        if (!vn) return null;
        return [`${filtro.startsWith("e:") ? filtro.slice(2) : "Nóminas"} · ${vn[1]}`, vn[2], parte === "n" ? "num" : "eur"];
      }
      if (kind === "r") {
        const r = VALORES_RENTA.find((x) => x[0] === ident);
        return r ? [`Renta · ${r[1]}`, r[2], r[3]] : null;
      }
      if (kind === "t") {
        const t = TOTALES.find((x) => x[0] === ident);
        return t ? [t[1], t[2], "eur"] : null;
      }
      if (kind === "k") {
        const k = this.datos.categorias().find((c) => c.id === ident);
        return k ? [k.nombre, k.color || "#7D8694", "eur"] : null;
      }
      const c = this.datos.concepto(ident);
      return c ? [c.nombre, c.color || "#7D8694", c.formato || "eur"] : null;
    }

    serie(item, meses, previsto, repartir, conDatos) {
      const [kind, ident] = item;
      if (kind === "f") return this.serieFacturas(ident, repartir);
      if (kind === "n") return this.serieNominas(ident);
      if (kind === "r") return this.serieRenta(ident);
      const cons = this.datos.conceptos();
      if (kind === "t") {
        if (ident === "resultado") {
          const p = ["ingreso", "gasto", "ahorro"].map((t) => this.serieMensual(new Set(cons.filter((c) => c.tipo === t).map((c) => c.id)), previsto));
          const out = new Map();
          for (const k of new Set([...p[0].keys(), ...p[1].keys(), ...p[2].keys()])) out.set(k, (p[0].get(k) || 0) - (p[1].get(k) || 0) - (p[2].get(k) || 0));
          return out;
        }
        return this.serieMensual(new Set(cons.filter((c) => c.tipo === ident).map((c) => c.id)), previsto);
      }
      if (kind === "k") return this.serieMensual(new Set(cons.filter((c) => c.categoria_id === ident).map((c) => c.id)), previsto);
      const con = this.datos.concepto(ident);
      if (con && con.tipo === C.TIPO_CUENTA) {
        const out = new Map();
        for (const [a, m] of meses) {
          if (conDatos.has(`${a}|${m}`) || this.datos.importe(ident, a, m)) {
            const [v] = this.datos.valorCuenta(ident, a, m);
            if (v !== null && v !== undefined) out.set(`${a}|${m}`, v);
          }
        }
        return out;
      }
      return this.serieMensual(new Set([ident]), previsto);
    }

    calcular(cfgIn) {
      const cfg = Object.assign({}, CONFIG_INICIAL, cfgIn || {});
      const items = [];
      for (const x of cfg.datos || []) {
        const item = [x[0], x[1]];
        const info = this.describir(item);
        if (info) items.push([item, info]);
      }
      let [desde, hasta] = this.resolverPeriodo(cfg.periodo);
      const entre = (d, h) => {
        const out = [];
        for (let n = d[0] * 12 + d[1] - 1; n <= h[0] * 12 + h[1] - 1; n++) out.push([Math.floor(n / 12), n % 12 + 1]);
        return out;
      };
      let meses = entre(desde, hasta);
      const ptxt = (d, h) => {
        if (d[1] === 1 && h[1] === 12) return d[0] === h[0] ? String(d[0]) : `${d[0]} – ${h[0]}`;
        return d[0] === h[0] && d[1] === h[1] ? `${C.MESES[d[1] - 1]} ${d[0]}` : `${C.MESES[d[1] - 1]} ${d[0]} – ${C.MESES[h[1] - 1]} ${h[0]}`;
      };
      if (!items.length || !meses.length) return { etiquetas: [], series: [], valores: new Map(), pct: false, periodo_txt: ptxt(desde, hasta), formatos: {}, lineas: new Set() };
      const previsto = cfg.previsto !== false, repartir = cfg.repartir !== false;
      const conDatos = this.mesesConDatos();
      const datos = items.map(([item]) => this.serie(item, meses, previsto, repartir, conDatos));
      if ((cfg.periodo || {}).modo === "todo") {
        const enMeses = new Set(meses.map(([a, m]) => `${a}|${m}`));
        const hay = [...new Set(datos.flatMap((d) => [...d.keys()]))].filter((k) => enMeses.has(k))
          .map((k) => k.split("|").map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        if (hay.length) { desde = hay[0]; hasta = hay[hay.length - 1]; meses = entre(desde, hasta); }
      }
      const periodo_txt = ptxt(desde, hasta);
      // colores: el suyo si está libre; si no, uno de la paleta
      const usados = new Set(), colores = [];
      for (const [, [, color]] of items) {
        let c = color && !usados.has(color.toUpperCase()) ? color : SERIE_TARTA.find((x) => !usados.has(x.toUpperCase())) || SERIE_TARTA[colores.length % SERIE_TARTA.length];
        colores.push(c);
        usados.add(c.toUpperCase());
      }
      const propios = cfg.colores || {};
      items.forEach(([item], j) => { if (propios[`${item[0]}|${item[1]}`]) colores[j] = propios[`${item[0]}|${item[1]}`]; });
      const pct = items.every(([, info]) => info[2] === "pct");
      const media = cfg.calculo === "media";
      const formatos = {};
      let formatosEt = null, colsEt = null;
      const eje = cfg.eje || "meses";
      let etiquetas = [];
      const series = [], valores = new Map();
      const agregar = (vm, grupo) => {
        const vals = grupo.map(([a, m]) => vm.get(`${a}|${m}`)).filter((v) => v !== undefined);
        if (!vals.length) return null;
        if (vals.some((v) => v instanceof Cociente)) return vals.reduce((s, v) => s.mas(v), new Cociente()).valor();
        const suma = vals.reduce((s, v) => s + v, 0);
        if (pct) return suma / vals.length;
        if (media) return suma / Math.max(1, grupo.filter(([a, m]) => conDatos.has(`${a}|${m}`)).length || vals.length);
        return suma;
      };
      if (eje === "meses") {
        const varios = new Set(meses.map((x) => x[0])).size > 1;
        etiquetas = meses.map(([a, m]) => (varios ? `${C.MESES_CORTOS[m - 1][0]}${C.MESES_CORTOS[m - 1].slice(1).toLowerCase()} ${String(a % 100).padStart(2, "0")}` : C.MESES[m - 1]));
        items.forEach(([, [nombre, , fmt]], j) => {
          series.push([`s${j}`, nombre, colores[j]]);
          formatos[`s${j}`] = fmt;
          meses.forEach(([a, m], i) => {
            const v = datos[j].get(`${a}|${m}`);
            if (v !== undefined && val(v) !== null) valores.set(`${i}|s${j}`, val(v));
          });
        });
      } else if (eje === "trimestres") {
        const trims = [...new Set(meses.map(([a, m]) => `${a}|${Math.floor((m - 1) / 3) + 1}`))].map((k) => k.split("|").map(Number));
        etiquetas = trims.map(([a, q]) => `T${q} ${a}`);
        items.forEach(([, [nombre, , fmt]], j) => {
          series.push([`s${j}`, nombre, colores[j]]);
          formatos[`s${j}`] = fmt;
          trims.forEach(([a, q], i) => {
            const v = agregar(datos[j], meses.filter(([aa, mm]) => aa === a && Math.floor((mm - 1) / 3) + 1 === q));
            if (v !== null) valores.set(`${i}|s${j}`, v);
          });
        });
      } else if (eje === "anios") {
        const anios = [...new Set(meses.map((x) => x[0]))];
        etiquetas = anios.map(String);
        items.forEach(([, [nombre, , fmt]], j) => {
          series.push([`s${j}`, nombre, colores[j]]);
          formatos[`s${j}`] = fmt;
          anios.forEach((a, i) => {
            const v = agregar(datos[j], meses.filter(([aa]) => aa === a));
            if (v !== null) valores.set(`${i}|s${j}`, v);
          });
        });
      } else if (eje === "mes_del_anio") {
        const anios = [...new Set(meses.map((x) => x[0]))];
        const enMeses = new Set(meses.map(([a, m]) => `${a}|${m}`));
        etiquetas = C.MESES.map((m) => m.slice(0, 3));
        items.forEach(([, [nombre, , fmt]], j) => {
          anios.forEach((a, k) => {
            const clave = `s${j}_${a}`;
            formatos[clave] = fmt;
            const col = items.length === 1 ? SERIE_TARTA[k % SERIE_TARTA.length]
              : mezclar(colores[j], "#FFFFFF", 0.6 * (anios.length - 1 - k) / Math.max(1, anios.length - 1));
            let hay = false;
            for (let m = 1; m <= 12; m++) {
              const v = datos[j].get(`${a}|${m}`);
              if (v !== undefined && enMeses.has(`${a}|${m}`) && val(v) !== null) { valores.set(`${m - 1}|${clave}`, val(v)); hay = true; }
            }
            if (hay) series.push([clave, items.length === 1 ? String(a) : `${nombre} ${a}`, col]);
          });
        });
      } else {
        etiquetas = items.map(([, [nombre]]) => nombre);
        colsEt = colores;
        formatosEt = items.map(([, [, , f]]) => f);
        formatos.s0 = new Set(formatosEt).size === 1 ? formatosEt[0] : "eur";
        series.push(["s0", `${media ? "Media al mes" : "Total"} · ${periodo_txt}`, "#5B9BD5"]);
        items.forEach((_, i) => {
          const v = agregar(datos[i], meses);
          if (v !== null) valores.set(`${i}|s0`, v);
        });
      }
      if (cfg.acumulado && eje !== "elementos") {
        for (const [clave] of series) {
          const f = formatos[clave] || "eur";
          if (!["eur", "num"].includes(f) && !f.startsWith("u")) continue;
          let s = 0;
          etiquetas.forEach((_, i) => { const k = `${i}|${clave}`; if (valores.has(k)) { s += valores.get(k); valores.set(k, s); } });
        }
      }
      const comoLinea = new Set((cfg.como_linea || []).map((x) => `${x[0]}|${x[1]}`));
      const lineas = new Set();
      items.forEach(([item], j) => {
        if (comoLinea.has(`${item[0]}|${item[1]}`)) for (const [k] of series) if (k === `s${j}` || k.startsWith(`s${j}_`)) lineas.add(k);
      });
      return { etiquetas, series, valores, pct, lineas, colores_etiquetas: colsEt, periodo_txt, formatos, formatos_etiquetas: formatosEt };
    }

    tituloAuto(cfg) {
      const n = (cfg.datos || []).map((x) => this.describir([x[0], x[1]])).filter(Boolean).map((x) => x[0]);
      if (!n.length) return "Diagrama nuevo";
      return `${n.slice(0, 3).join(", ")}${n.length > 3 ? ` y ${n.length - 3} más` : ""} · ${(EJES.find((e) => e[0] === cfg.eje) || ["", ""])[1].toLowerCase()}`;
    }

    /** Todo lo que se puede dibujar, en grupos: [[título, [[item, nombre]]]]. */
    catalogo() {
      const g = [];
      g.push(["Totales", TOTALES.map(([k, n]) => [["t", k], n])]);
      for (const cat of this.datos.categorias()) {
        const cons = this.datos.conceptos().filter((c) => c.categoria_id === cat.id);
        const lista = (cat.tipo === C.TIPO_CUENTA ? [] : [[["k", cat.id], `Toda la categoría «${cat.nombre}»`]])
          .concat(cons.map((c) => [["c", c.id], c.nombre]));
        if (lista.length) g.push([cat.nombre, lista]);
      }
      const fs = this.doc.facturas;
      if (fs.length) {
        g.push(["Facturas · todas", VALORES_FACTURA.filter(([k]) => ["pagado", "total", "eur_mes", "n"].includes(k)).map(([k, n]) => [["f", `todo|${k}`], `Facturas · ${n}`])]);
        for (const [k, nombre, u] of TIPOS) {
          if (!fs.some((f) => (f.tipo || "otros") === k)) continue;
          g.push([`Facturas · ${nombre}`, VALORES_FACTURA.filter(([kv]) => u || !["consumo", "eur_unidad"].includes(kv))
            .map(([kv]) => [["f", `t:${k}|${kv}`], this.describir(["f", `t:${k}|${kv}`])[0]])]);
        }
        const provs = [...new Set(fs.map((f) => f.proveedor).filter(Boolean))].sort();
        if (provs.length) g.push(["Facturas · por compañía", provs.flatMap((p) => ["pagado", "total"].map((kv) => [["f", `p:${p}|${kv}`], this.describir(["f", `p:${p}|${kv}`])[0]]))]);
      }
      if (this.doc.nominas.length) {
        g.push(["Nóminas", VALORES_NOMINA.map(([k]) => [["n", `todo|${k}`], this.describir(["n", `todo|${k}`])[0]])]);
        const emp = [...new Set(this.doc.nominas.map((n) => n.empresa).filter(Boolean))].sort();
        if (emp.length > 1) g.push(["Nóminas por empresa", emp.flatMap((e) => VALORES_NOMINA.slice(0, 3).map(([k]) => [["n", `e:${e}|${k}`], this.describir(["n", `e:${e}|${k}`])[0]]))]);
      }
      if (this.doc.rentas.length) g.push(["Renta", VALORES_RENTA.map(([k]) => [["r", k], this.describir(["r", k])[0]])]);
      return g;
    }
  }

  const api = { TIPOS, NOMBRE_TIPO, UNIDAD_TIPO, COLOR_TIPO, TIPOS_NOMINA, NOMBRE_TIPO_NOMINA, OPC_RENTA, CAMPOS, SOLO_INFO,
    prepararDocs, leerDocs, json, aFecha, fechaTxt, periodoTxt, gasto, periodo, resultadoTxt, huecos, huecosNominas,
    EJES, PERIODOS, TIPOS_DIAGRAMA, CONFIG_INICIAL, SERIE_TARTA, fmtValor, esMedia, mezclar, Estadisticas };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Docs = api;
})(typeof window !== "undefined" ? window : globalThis);
