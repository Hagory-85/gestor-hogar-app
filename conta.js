/* Gestor Hogar para iPad/iPhone — cálculos de la contabilidad.
 * Es la misma lógica que motor_conta.py y formulas.py del programa del PC (fórmulas con nombres, filas de
 * cuenta, resumen del año), para que el iPad calcule exactamente lo mismo.
 * No toca la pantalla: trabaja con las tablas leídas de la base de datos (listas de objetos) y avisa de cada
 * cambio a «escribir(sql, parámetros)» para que se guarde también en el archivo .db. */
(function (raiz) {
  "use strict";

  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre",
    "Noviembre", "Diciembre"];
  const MESES_CORTOS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
  const TIPOS = [["ingreso", "Ingresos"], ["ahorro", "Ahorro"], ["gasto", "Gastos"]];
  const TIPO_CUENTA = "cuenta";
  const TIPOS_TODOS = TIPOS.concat([[TIPO_CUENTA, "Cuenta"]]);
  const FILAS_DESTACADAS = { cuenta: "#2A7FD4", plan_ahorro: "#26A69A" };
  const FILAS_CUENTA = [
    ["SALDO INICIAL", "inicio", "=[TOTAL (Ingresos-gastos)|-1]", "eur", "primero", "saldo_inicial"],
    ["Ingresos TOTALES", "tras_ingresos", "=[total:Ingresos]", "eur", "suma", "ingresos_tot"],
    ["Gastos TOTALES", "tras_ingresos", "=[total:Gastos]", "eur", "suma", "gastos_tot"],
    ["AHORRO (5%) Vacaciones", "tras_ahorro", "=[total:Ahorro] / [total:Ingresos]", "pct", "media", "ahorro_pct"],
    ["TOTAL (Ingresos-gastos)", "tras_ahorro",
      "=[SALDO INICIAL] + [Ingresos TOTALES] - [Gastos TOTALES] - [total:Ahorro]", "eur", "ultimo", "total"],
    ["FALTA CARGAR", "tras_ahorro", "=[total:Gastos por cargar]", "eur", "suma", "falta_cargar"],
    ["FALTA INGRESAR", "tras_ahorro", "=[Cuenta ok plus] + [total:Falta por ingresar]", "eur", "ultimo", "falta_ingresar"],
    ["Cuenta ok plus", "tras_ahorro", "=[SALDO INICIAL] + [total:Ingresos cargados] - [total:Gastos cargados] - [total:Ahorro]", "eur",
      "ultimo", "cuenta"],
    ["Cuenta plan ahorro facil", "tras_ahorro", "=[Cuenta plan ahorro facil|-1] + [total:Ahorro]", "eur", "ultimo",
      "plan_ahorro"],
  ];

  // ============================================================================================ utilidades
  function quitarAcentos(s) {
    return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function redondear(x, d) {
    d = d === undefined ? 2 : d;
    const f = Math.pow(10, d);
    return Math.round((x + Math.sign(x) * 1e-9) * f) / f;
  }

  function conMiles(entero) {
    return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function euros(x, decimales, simbolo) {
    if (x === null || x === undefined) return "—";
    decimales = decimales === undefined ? 2 : decimales;
    simbolo = simbolo === undefined ? true : simbolo;
    let neg = x < 0;
    let s = Math.abs(redondear(x, decimales)).toFixed(decimales);
    if (Number(s) === 0) neg = false;
    const [e, d] = s.split(".");
    s = (neg ? "-" : "") + conMiles(e) + (d ? "," + d : "");
    return simbolo ? s + " €" : s;
  }

  function importeTxt(x) {
    if (x === null || x === undefined) return "";
    x = redondear(x, 2);
    return euros(x, Math.abs(x - Math.round(x)) < 0.005 ? 0 : 2, false);
  }

  function numTxt(x, decimales) {
    if (x === null || x === undefined || x === "") return "";
    decimales = decimales === undefined ? 2 : decimales;
    let s;
    if (Math.abs(x - Math.round(x)) < 1e-9) s = conMiles(String(Math.abs(Math.round(x))));
    else {
      const [e, d] = Math.abs(x).toFixed(decimales).split(".");
      s = conMiles(e) + "," + d.replace(/0+$/, "");
      if (s.endsWith(",")) s = s.slice(0, -1);
    }
    return (x < 0 && s !== "0" ? "-" : "") + s;
  }

  function pctTxt(x, decimales) {
    if (x === null || x === undefined) return "—";
    decimales = decimales === undefined ? 1 : decimales;
    const [e, d] = Math.abs(x * 100).toFixed(decimales).split(".");
    return (x < 0 ? "-" : "") + conMiles(e) + (d ? "," + d : "") + " %";
  }

  // ---- expresiones con números (las sumas sencillas: «1.900,24 + 1446») y fórmulas (con referencias)
  function ErrorFormula(msg) {
    const e = new Error(msg);
    e.esFormula = true;
    return e;
  }

  /** Analiza una lista de piezas (números, operadores, paréntesis, funciones, referencias) y devuelve un árbol. */
  function analizar(piezas) {
    let i = 0;
    const ver = () => piezas[i];
    const tomar = () => piezas[i++];

    function expr() {
      let n = termino();
      while (ver() === "+" || ver() === "-") {
        const op = tomar();
        n = { op, a: n, b: termino() };
      }
      return n;
    }

    function termino() {
      let n = factor();
      while (ver() === "*" || ver() === "/") {
        const op = tomar();
        n = { op, a: n, b: factor() };
      }
      return n;
    }

    function factor() {
      if (ver() === "-" || ver() === "+") {
        const op = tomar();
        const n = factor();
        return op === "-" ? { op: "neg", a: n } : n;
      }
      let n = primario();
      while (ver() === "%") {
        tomar();
        n = { op: "/", a: n, b: { num: 100 } };
      }
      return n;
    }

    function primario() {
      const p = tomar();
      if (p === undefined) throw ErrorFormula("La fórmula está mal escrita (revisa los paréntesis y los signos).");
      if (typeof p === "object") return p; // número o referencia ya preparados
      if (p === "(") {
        const n = expr();
        if (tomar() !== ")") throw ErrorFormula("La fórmula está mal escrita (revisa los paréntesis y los signos).");
        return n;
      }
      if (/^[A-Z]+$/.test(p)) {
        if (tomar() !== "(") throw ErrorFormula("La fórmula está mal escrita (revisa los paréntesis y los signos).");
        const args = [];
        if (ver() !== ")") {
          args.push(expr());
          while (ver() === ";") {
            tomar();
            args.push(expr());
          }
        }
        if (tomar() !== ")") throw ErrorFormula("La fórmula está mal escrita (revisa los paréntesis y los signos).");
        return { fn: p, args };
      }
      throw ErrorFormula("La fórmula está mal escrita (revisa los paréntesis y los signos).");
    }

    const n = expr();
    if (i < piezas.length) throw ErrorFormula("La fórmula está mal escrita (revisa los paréntesis y los signos).");
    return n;
  }

  function numeroEs(p) {
    let q = p.replace(/ /g, "");
    if (q.includes(",")) q = q.replace(/\./g, "").replace(",", ".");
    else if ((q.match(/\./g) || []).length > 1 || /^\d{1,3}(\.\d{3})+$/.test(q)) q = q.replace(/\./g, "");
    if (!/^\d+(\.\d+)?$/.test(q)) return null;
    return Number(q);
  }

  /** «1.900,24 + 1446» → {v: 3346.24, f: «1.900,24 + 1.446»}; «» → {v: null, f: null}. Error → Error. */
  function calcularTexto(texto) {
    let s = String(texto || "").trim().replace(/€/g, "").replace(/−/g, "-").replace(/×/g, "*").replace(/÷/g, "/");
    s = s.replace(/^=+/, "").trim();
    if (!s) return { v: null, f: null };
    if (!/^[\d\s.,+\-*/()]+$/.test(s)) throw new Error(`No es un importe: «${texto}»`);
    const piezas = [];
    for (let p of s.split(/([+\-*/()])/)) {
      p = p.trim().replace(/ /g, "");
      if (!p) continue;
      if ("+-*/()".includes(p)) piezas.push(p);
      else {
        const n = numeroEs(p);
        if (n === null) throw new Error(`No es un importe: «${texto}»`);
        piezas.push({ num: n });
      }
    }
    let v;
    try {
      v = evaluar(analizar(piezas), [], true);
    } catch (e) {
      throw new Error(`No es un importe: «${texto}»`);
    }
    if (!isFinite(v)) throw new Error(`No es un importe: «${texto}»`);
    v = redondear(v, 2);
    const esOperacion = piezas.some((p, k) => typeof p === "string" && "+-*/".includes(p) && k > 0) ||
      piezas.includes("(");
    return { v, f: esOperacion ? formulaBonita(piezas) : null };
  }

  function formulaBonita(piezas) {
    const sim = { "-": "−", "*": "×", "/": "÷", "+": "+" };
    let out = "";
    piezas.forEach((p, k) => {
      if (typeof p === "object") out += numTxt(p.num);
      else if (p === "(" || p === ")") out += p;
      else {
        const prev = piezas[k - 1];
        const binario = prev !== undefined && (typeof prev === "object" || prev === ")");
        out += binario ? ` ${sim[p]} ` : (p === "-" ? "-" : p);
      }
    });
    return out.trim();
  }

  const FUNCIONES = {
    SUMA: (a) => a.reduce((x, y) => x + y, 0),
    PROMEDIO: (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0),
    MAX: (a) => (a.length ? Math.max(...a) : 0),
    MIN: (a) => (a.length ? Math.min(...a) : 0),
    ABS: (a) => {
      if (a.length !== 1) throw ErrorFormula("Argumentos no válidos en ABS.");
      return Math.abs(a[0]);
    },
    REDONDEAR: (a) => {
      if (a.length < 1 || a.length > 2) throw ErrorFormula("Argumentos no válidos en REDONDEAR.");
      return redondear(a[0], a.length > 1 ? Math.trunc(a[1]) : 2);
    },
  };

  function evaluar(n, vals, simple) {
    if (n.num !== undefined) return n.num;
    if (n.ref !== undefined) {
      const v = vals[n.ref];
      return Array.isArray(v) ? v.reduce((x, y) => x + y, 0) : v;
    }
    if (n.fn) {
      const args = [];
      for (const a of n.args) {
        if (a.ref !== undefined && Array.isArray(vals[a.ref])) args.push(...vals[a.ref]);
        else args.push(evaluar(a, vals, simple));
      }
      return FUNCIONES[n.fn](args);
    }
    if (n.op === "neg") return -evaluar(n.a, vals, simple);
    const a = evaluar(n.a, vals, simple), b = evaluar(n.b, vals, simple);
    if (n.op === "+") return a + b;
    if (n.op === "-") return a - b;
    if (n.op === "*") return a * b;
    if (b === 0) {
      if (simple) throw new Error("división por cero");
      return 0; // un mes sin ingresos: el porcentaje es 0 y no un error
    }
    return a / b;
  }

  // ============================================================================================ fórmulas
  const MESES_TXT = { ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5,
    jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, sep: 9, sept: 9, septiembre: 9, setiembre: 9, oct: 10,
    octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12 };
  const TIPOS_TXT = { ingresos: "ingreso", ingreso: "ingreso", gastos: "gasto", gasto: "gasto", ahorro: "ahorro",
    ahorros: "ahorro", "falta por cargar": "falta_cargar", "falta cargar": "falta_cargar",
    "pendiente de cargar": "falta_cargar", "falta por ingresar": "falta_ingresar",
    "falta ingresar": "falta_ingresar", "pendiente de ingresar": "falta_ingresar",
    "gastos por cargar": "falta_gasto", "gasto por cargar": "falta_gasto", "ahorro por cargar": "falta_ahorro",
    "ahorros por cargar": "falta_ahorro", "ingresos cargados": "ingreso_cargado", "ingreso cargado": "ingreso_cargado",
    "gastos cargados": "gasto_cargado", "gasto cargado": "gasto_cargado", "ahorro cargado": "ahorro_cargado",
    "ahorros cargados": "ahorro_cargado" };
  const NOMBRE_TOTAL = { ingreso: "Ingresos", gasto: "Gastos", ahorro: "Ahorro", falta_cargar: "Falta por cargar",
    falta_ingresar: "Falta por ingresar", falta_gasto: "Gastos por cargar", falta_ahorro: "Ahorro por cargar",
    ingreso_cargado: "Ingresos cargados", gasto_cargado: "Gastos cargados", ahorro_cargado: "Ahorro cargado" };
  const REF = /\[([^\[\]]+)\]/g;

  function esFormula(texto) {
    return !!texto && texto.trimStart().startsWith("=") && (texto.includes("[") || /[A-Za-z]/.test(texto));
  }

  function norm(s) {
    return quitarAcentos(String(s)).toLowerCase().replace(/\s+/g, " ").trim();
  }

  function partir(s, sep) {
    const i = s.indexOf(sep);
    return i < 0 ? [s, ""] : [s.slice(0, i), s.slice(i + 1)];
  }

  function mesCanon(s) {
    s = norm(s);
    if (s === "" || s === "mismo" || s === "este") return "";
    if (s === "anterior" || s === "mes anterior") return "r-1";
    if (s === "siguiente" || s === "mes siguiente") return "r+1";
    let m = /^([+-])\s*(\d{1,3})$/.exec(s);
    if (m) return `r${m[1]}${parseInt(m[2], 10)}`;
    m = /^([a-z]+)\.?\s*(\d{4})?$/.exec(s);
    if (m && MESES_TXT[m[1]]) return `m${MESES_TXT[m[1]]}` + (m[2] ? `y${m[2]}` : "");
    m = /^(\d{1,2})\s*\/\s*(\d{4})$/.exec(s) || /^(\d{4})\s*-\s*(\d{1,2})$/.exec(s);
    if (m) {
      const [a, b] = [m[1], m[2]];
      const [mes, anio] = b.length === 4 ? [parseInt(a, 10), parseInt(b, 10)] : [parseInt(b, 10), parseInt(a, 10)];
      if (mes >= 1 && mes <= 12) return `m${mes}y${anio}`;
    }
    if (/^\d+$/.test(s) && parseInt(s, 10) >= 1 && parseInt(s, 10) <= 12) return `m${parseInt(s, 10)}`;
    throw ErrorFormula(`No entiendo el mes «${s}». Usa por ejemplo: mar, mar 2025, -1, ene:jun o año.`);
  }

  function specCanon(s) {
    s = (s || "").trim();
    if (["ano", "año", "todo el ano", "anual"].includes(norm(s))) return "m1:m12";
    if (s.includes(":")) {
      const [a, b] = partir(s, ":");
      return `${mesCanon(a)}:${mesCanon(b)}`;
    }
    return mesCanon(s);
  }

  function mesVisible(c) {
    if (c === "") return "";
    if (c.startsWith("r")) return c.slice(1);
    const m = /^m(\d+)(?:y(\d+))?$/.exec(c);
    if (!m) return c;
    const txt = MESES_CORTOS[parseInt(m[1], 10) - 1].toLowerCase();
    return m[2] ? `${txt} ${m[2]}` : txt;
  }

  function specVisible(c) {
    if (c === "m1:m12") return "año";
    if (c.includes(":")) {
      const [a, b] = partir(c, ":");
      return `${mesVisible(a)}:${mesVisible(b)}`;
    }
    return mesVisible(c);
  }

  function resolverMes(c, anio, mes) {
    if (c === "") return [anio, mes];
    if (c.startsWith("r")) {
      const n = anio * 12 + mes - 1 + parseInt(c.slice(1), 10);
      return [Math.floor(n / 12), (n % 12 + 12) % 12 + 1];
    }
    const m = /^m(\d+)(?:y(\d+))?$/.exec(c);
    return [m[2] ? parseInt(m[2], 10) : anio, parseInt(m[1], 10)];
  }

  function mesesDe(spec, anio, mes) {
    if (spec.includes(":")) {
      const [a, b] = partir(spec, ":");
      const [a1, m1] = resolverMes(a, anio, mes), [a2, m2] = resolverMes(b, anio, mes);
      let i = a1 * 12 + m1 - 1, j = a2 * 12 + m2 - 1;
      if (i > j) [i, j] = [j, i];
      const out = [];
      for (let n = i; n <= j; n++) out.push([Math.floor(n / 12), n % 12 + 1]);
      return out;
    }
    return [resolverMes(spec, anio, mes)];
  }

  class Nombres {
    constructor(datos) {
      this.conceptos = new Map(datos.conceptos().map((c) => [c.id, c]));
      this.categorias = new Map(datos.categorias().map((c) => [c.id, c]));
      this.porNombreCon = new Map();
      for (const c of this.conceptos.values()) if (!this.porNombreCon.has(norm(c.nombre))) this.porNombreCon.set(norm(c.nombre), c.id);
      this.porNombreCat = new Map();
      for (const c of this.categorias.values()) this.porNombreCat.set(norm(c.nombre), c.id);
    }

    interno(nombre) {
      let n = norm(nombre), cual = null;
      for (const [pref, k] of [["concepto:", "c"], ["categoria:", "k"], ["cat:", "k"], ["total:", "t"]]) {
        if (n.startsWith(pref)) {
          n = n.slice(pref.length).trim();
          cual = k;
          break;
        }
      }
      if ((cual === null || cual === "c") && this.porNombreCon.has(n)) return `c${this.porNombreCon.get(n)}`;
      if ((cual === null || cual === "k") && this.porNombreCat.has(n)) return `k${this.porNombreCat.get(n)}`;
      if ((cual === null || cual === "t") && TIPOS_TXT[n]) return `t:${TIPOS_TXT[n]}`;
      throw ErrorFormula(`No hay ningún concepto ni categoría que se llame «${String(nombre).trim()}».`);
    }

    visible(ident) {
      if (ident.startsWith("c")) {
        const c = this.conceptos.get(parseInt(ident.slice(1), 10));
        return c ? c.nombre : "¿concepto borrado?";
      }
      if (ident.startsWith("k")) {
        const k = this.categorias.get(parseInt(ident.slice(1), 10));
        if (!k) return "¿categoría borrada?";
        return (this.porNombreCon.has(norm(k.nombre)) ? "cat:" : "") + k.nombre;
      }
      const tipo = ident.slice(2);
      const nombre = NOMBRE_TOTAL[tipo] || tipo;
      return (this.porNombreCon.has(norm(nombre)) || this.porNombreCat.has(norm(nombre)) ? "total:" : "") + nombre;
    }
  }

  function aInterno(texto, nombres) {
    let t = String(texto).trim();
    if (!t.startsWith("=")) t = "=" + t;
    const interna = t.replace(REF, (_, dentro) => {
      const [nombre, spec] = partir(dentro, "|");
      return `[${nombres.interno(nombre)}${spec.trim() ? "|" + specCanon(spec) : ""}]`;
    });
    preparar(interna);
    return interna;
  }

  function aVisible(formula, nombres) {
    return String(formula || "").replace(REF, (_, dentro) => {
      const [ident, spec] = partir(dentro, "|");
      return `[${nombres.visible(ident)}${spec ? "|" + specVisible(spec) : ""}]`;
    });
  }

  const cachePreparar = new Map();

  /** Fórmula interna → {arbol, refs: [[ident, spec]]}. */
  function preparar(interna) {
    if (cachePreparar.has(interna)) return cachePreparar.get(interna);
    let s = interna.trim().replace(/^=+/, "");
    const refs = [];
    s = s.replace(REF, (_, dentro) => {
      const [ident, spec] = partir(dentro, "|");
      refs.push([ident, spec]);
      return ` __r${refs.length - 1} `;
    });
    s = s.replace(/−/g, "-").replace(/×/g, "*").replace(/÷/g, "/").replace(/€/g, "");
    if (!/^[\wÁÉÍÓÚáéíóúñÑ\s.,+\-*/()%;]*$/.test(s)) throw ErrorFormula("La fórmula tiene caracteres que no entiendo.");
    const piezas = [];
    for (let p of s.split(/(__r\d+|[A-Za-zÁÉÍÓÚáéíóúñÑ_]+|[+\-*/();%])/)) {
      p = p.trim();
      if (!p) continue;
      if (/^__r\d+$/.test(p)) piezas.push({ ref: parseInt(p.slice(3), 10) });
      else if (/^[A-Za-zÁÉÍÓÚáéíóúñÑ_]+$/.test(p)) {
        const nombre = quitarAcentos(p).toUpperCase();
        if (!FUNCIONES[nombre]) throw ErrorFormula(`No conozco la función «${p}». Puedes usar: ${Object.keys(FUNCIONES).join(", ")}.`);
        piezas.push(nombre);
      } else if ("+-*/();%".includes(p)) piezas.push(p);
      else {
        const n = numeroEs(p);
        if (n === null) throw ErrorFormula(`No entiendo «${p}».`);
        piezas.push({ num: n });
      }
    }
    if (!piezas.length) throw ErrorFormula("La fórmula está vacía.");
    const res = { arbol: analizar(piezas), refs };
    cachePreparar.set(interna, res);
    return res;
  }

  function calcularFormula(interna, anio, mes, valorDe) {
    const { arbol, refs } = preparar(interna);
    const vals = refs.map(([ident, spec]) => {
      const meses = mesesDe(spec, anio, mes);
      if (spec.includes(":")) return meses.map(([a, m]) => valorDe(ident, a, m));
      return valorDe(ident, meses[0][0], meses[0][1]);
    });
    return redondear(evaluar(arbol, vals, false), 2);
  }

  // ============================================================================================ datos
  const k3 = (c, a, m) => `${c}|${a}|${m}`;

  class Datos {
    /** tablas: {categorias, conceptos, importes, anios} (listas de objetos como salen de la base de datos).
     *  escribir(sql, parámetros): guarda cada cambio en el archivo. */
    constructor(tablas, escribir) {
      this.escribir = escribir || (() => {});
      this._cats = (tablas.categorias || []).map((c) => Object.assign({}, c));
      this._cons = (tablas.conceptos || []).map((c) => Object.assign({}, c));
      this.celdas = new Map();
      for (const f of tablas.importes || []) this.celdas.set(k3(f.concepto_id, f.anio, f.mes), Object.assign({}, f));
      this._anios = (tablas.anios || []).map((f) => Object.assign({}, f));
      this.errores = new Map();
      this.calc = null;
      this._ordenar();
      this.recalcular();
    }

    _ordenar() {
      const ot = Object.fromEntries(TIPOS_TODOS.map(([k], i) => [k, i]));
      this._catsOrd = this._cats.slice().sort((a, b) =>
        (ot[a.tipo] ?? 9) - (ot[b.tipo] ?? 9) || (a.orden || 0) - (b.orden || 0) || a.id - b.id);
      const cats = new Map(this._catsOrd.map((c, i) => [c.id, [c, i]]));
      this._consOrd = this._cons.map((f) => {
        const [c, i] = cats.get(f.categoria_id) || [{}, 999];
        return Object.assign({}, f, { categoria: c.nombre || "?", tipo: c.tipo || "gasto", color: c.color, _oc: i });
      }).sort((a, b) => a._oc - b._oc || (a.orden || 0) - (b.orden || 0) || a.id - b.id);
      this._conMap = new Map(this._consOrd.map((c) => [c.id, c]));
    }

    categorias() { return this._catsOrd; }
    conceptos() { return this._consOrd; }
    concepto(id) { return this._conMap.get(id); }
    importe(cid, a, m) { return this.celdas.get(k3(cid, a, m)) || null; }
    vacia() { return this.celdas.size === 0; }

    anios() {
      const s = new Set([new Date().getFullYear()]);
      for (const f of this.celdas.values()) s.add(f.anio);
      for (const f of this._anios) s.add(f.anio);
      return [...s].sort((a, b) => a - b);
    }

    filaCuenta(rol) {
      const c = this._consOrd.find((x) => x.rol === rol);
      return c ? c.id : null;
    }

    // ------------------------------------------------------------------ cambios
    guardarImporte(cid, anio, mes, importe, formula, estado, nota, recalcular = true) {
      const f = { concepto_id: cid, anio, mes, importe: importe ?? null, formula: formula || null,
        estado: estado || "real", nota: nota || null };
      this.celdas.set(k3(cid, anio, mes), f);
      this.escribir("INSERT OR REPLACE INTO importes (concepto_id, anio, mes, importe, formula, estado, nota) " +
        "VALUES (?,?,?,?,?,?,?)", [cid, anio, mes, f.importe, f.formula, f.estado, f.nota]);
      if (recalcular) this.recalcular();
    }

    borrarImporte(cid, anio, mes, recalcular = true) {
      this.celdas.delete(k3(cid, anio, mes));
      this.escribir("DELETE FROM importes WHERE concepto_id=? AND anio=? AND mes=?", [cid, anio, mes]);
      if (recalcular) this.recalcular();
    }

    /** Pone la celda como estaba (fila o null), para deshacer. */
    poner(cid, anio, mes, fila, recalcular = true) {
      if (fila) this.guardarImporte(cid, anio, mes, fila.importe, fila.formula, fila.estado, fila.nota, recalcular);
      else this.borrarImporte(cid, anio, mes, recalcular);
    }

    cambiarEstado(cid, anio, mes, estado) {
      const f = this.importe(cid, anio, mes);
      if (!f) return;
      f.estado = estado;
      this.escribir("UPDATE importes SET estado=? WHERE concepto_id=? AND anio=? AND mes=?", [estado, cid, anio, mes]);
      this.recalcular();
    }

    /** Lo que se escribe en una celda: número, suma («1900,24 + 1446») o fórmula («=[Luz] + [Gas]»).
     *  Error → Error (y no cambia nada). Devuelve el valor. */
    guardarTexto(cid, anio, mes, texto, estado, nota) {
      texto = String(texto || "").trim();
      if (esFormula(texto)) {
        const interna = aInterno(texto, new Nombres(this));
        const antes = this.importe(cid, anio, mes);
        const copia = antes ? Object.assign({}, antes) : null;
        this.guardarImporte(cid, anio, mes, null, interna, estado, nota);
        const error = this.errores.get(k3(cid, anio, mes));
        if (error) {
          this.poner(cid, anio, mes, copia);
          throw ErrorFormula(error);
        }
        const c = this.concepto(cid);
        if (c && c.tipo === TIPO_CUENTA) return this.valorCuenta(cid, anio, mes)[0];
        return this.importe(cid, anio, mes).importe;
      }
      const { v, f } = calcularTexto(texto);
      this.guardarImporte(cid, anio, mes, v, f, estado, nota);
      return v;
    }

    /** Valor que tendría la celda con ese texto, sin guardar nada. Error → Error. */
    probarTexto(cid, anio, mes, texto) {
      texto = String(texto || "").trim();
      if (!esFormula(texto)) return calcularTexto(texto).v;
      const interna = aInterno(texto, new Nombres(this));
      const calc = new Calculadora(this, [k3(cid, anio, mes), interna]);
      calc.calcularTodo();
      const k = k3(cid, anio, mes);
      if (calc.errores.has(k)) throw ErrorFormula(calc.errores.get(k));
      const [v, err] = calc.valorFila(cid, anio, mes);
      if (err) throw ErrorFormula(err);
      return v;
    }

    textoCelda(cid, anio, mes) {
      const f = this.importe(cid, anio, mes);
      if (!f) return "";
      if ((f.formula || "").startsWith("=")) return aVisible(f.formula, new Nombres(this));
      if (f.formula) return f.formula;
      return f.importe === null || f.importe === undefined ? "" : numTxt(f.importe);
    }

    recalcular() {
      let calc;
      try {
        calc = new Calculadora(this);
        calc.calcularTodo();
      } catch (e) {
        this.errores = new Map();
        this.calc = null;
        return;
      }
      this.calc = calc;
      this.errores = calc.errores;
      for (const [k, v] of calc.valoresFormulas()) {
        const f = this.celdas.get(k);
        if (f && f.importe !== v) {
          f.importe = v;
          this.escribir("UPDATE importes SET importe=? WHERE concepto_id=? AND anio=? AND mes=?",
            [v, f.concepto_id, f.anio, f.mes]);
        }
      }
    }

    valorCuenta(cid, anio, mes) {
      if (!this.calc) return [null, null];
      return this.calc.valorFila(cid, anio, mes);
    }

    // ------------------------------------------------------------------ resumen de un año
    resumenAnio(anio, conPrevisto = true) {
      const celdas = new Map();
      for (const f of this.celdas.values()) if (f.anio === anio) celdas.set(`${f.concepto_id}|${f.mes}`, Object.assign({}, f));
      let nombres = null;
      for (const [k, f] of celdas) {
        if ((f.formula || "").startsWith("=")) {
          nombres = nombres || new Nombres(this);
          f.formula_txt = aVisible(f.formula, nombres);
          f.error = this.errores.get(k3(f.concepto_id, anio, f.mes)) || null;
        }
      }
      const conceptos = this.conceptos(), cats = this.categorias();
      const tipoDe = new Map(conceptos.map((c) => [c.id, c.tipo]));
      const catDe = new Map(conceptos.map((c) => [c.id, c.categoria_id]));
      const z = () => new Array(12).fill(0);
      const porConcepto = new Map(), porCat = new Map();
      const tipo = { ingreso: z(), ahorro: z(), gasto: z() }, previsto = { ingreso: z(), ahorro: z(), gasto: z() };
      const real = { ingreso: z(), ahorro: z(), gasto: z() };
      const previstoCat = new Map();  // lo que falta por cargar de cada categoría
      const conDatos = new Array(12).fill(false), pendientes = Array.from({ length: 12 }, () => []);
      for (const f of celdas.values()) {
        const cid = f.concepto_id, i = f.mes - 1;
        if (!tipoDe.has(cid) || tipoDe.get(cid) === TIPO_CUENTA) continue;
        const v = f.importe, t = tipoDe.get(cid);
        if (f.estado === "previsto") {
          pendientes[i].push(cid);
          if (v !== null && v !== undefined) {
            previsto[t][i] += v;
            if (!previstoCat.has(catDe.get(cid))) previstoCat.set(catDe.get(cid), z());
            previstoCat.get(catDe.get(cid))[i] += v;
          }
          if (!conPrevisto) continue;
        } else if (v !== null && v !== undefined) real[t][i] += v;
        conDatos[i] = true;
        if (v === null || v === undefined) continue;
        if (!porConcepto.has(cid)) porConcepto.set(cid, new Array(12).fill(null));
        const fila = porConcepto.get(cid);
        fila[i] = (fila[i] || 0) + v;
        if (!porCat.has(catDe.get(cid))) porCat.set(catDe.get(cid), z());
        porCat.get(catDe.get(cid))[i] += v;
        tipo[t][i] += v;
      }
      const resultado = z().map((_, i) => tipo.ingreso[i] - tipo.gasto[i] - tipo.ahorro[i]);
      const cuenta = new Map();
      let ultimoDato = -1;
      for (let i = 0; i < 12; i++) if (conDatos[i] || pendientes[i].length) ultimoDato = i;
      const cuentaIds = conceptos.filter((c) => c.tipo === TIPO_CUENTA);
      if (cuentaIds.length && this.calc) {
        nombres = nombres || new Nombres(this);
        for (const c of cuentaIds) {
          const txtDef = aVisible(c.formula_def || "", nombres);
          const fila = new Array(12).fill(null);
          for (let m = 0; m < 12; m++) {
            const propia = celdas.get(`${c.id}|${m + 1}`);
            if (m > ultimoDato && !propia) continue;
            const [v, err] = this.valorCuenta(c.id, anio, m + 1);
            fila[m] = v;
            cuenta.set(`${c.id}|${m + 1}`, {
              valor: v, error: err, a_mano: !!propia,
              formula_txt: (propia && propia.formula_txt) ||
                (propia && !(propia.formula || "").startsWith("=") ? null : txtDef),
              formula_def_txt: txtDef, nota: propia ? propia.nota : null,
            });
          }
          porConcepto.set(c.id, fila);
        }
      }
      const total = {};
      for (const [k] of TIPOS) total[k] = tipo[k].reduce((x, y) => x + y, 0);
      return { anio, conceptos, categorias: cats, celdas, cuenta, porConcepto, porCategoria: porCat, tipo, previsto, previstoCat,
        real, pendientes, resultado, mesesConDatos: conDatos, total, hayPrevisto: pendientes.some((p) => p.length) };
    }

    /** Lo de un mes para marcar lo cargado: [{concepto, celda}] agrupado por tipo y categoría. */
    mes(anio, mes) {
      const out = [];
      for (const c of this.conceptos()) {
        if (c.tipo === TIPO_CUENTA) continue;
        const f = this.importe(c.id, anio, mes);
        if (f) out.push({ concepto: c, celda: f });
      }
      return out;
    }
  }

  // ============================================================================================ calculadora
  class Calculadora {
    constructor(datos, extra) {
      this.celdas = new Map();
      for (const [k, f] of datos.celdas) this.celdas.set(k, f);
      if (extra) {
        const [k, fml] = extra;
        const viejo = this.celdas.get(k) || { importe: null, estado: "real" };
        const [cid, a, m] = k.split("|").map(Number);
        this.celdas.set(k, Object.assign({}, viejo, { concepto_id: cid, anio: a, mes: m, formula: fml }));
      }
      const cons = datos.conceptos();
      this.tipoDe = new Map(cons.map((c) => [c.id, c.tipo]));
      this.catDe = new Map(cons.map((c) => [c.id, c.categoria_id]));
      this.cuenta = new Map(cons.filter((c) => c.tipo === TIPO_CUENTA).map((c) => [c.id, c.formula_def || ""]));
      this.form = new Map();
      for (const [k, f] of this.celdas) if ((f.formula || "").startsWith("=")) this.form.set(k, f.formula);
      this.porMes = new Map();
      const meses = [];
      for (const f of this.celdas.values()) {
        const t = this.tipoDe.get(f.concepto_id);
        if (t !== undefined && t !== TIPO_CUENTA) {
          const km = `${f.anio}|${f.mes}`;
          if (!this.porMes.has(km)) this.porMes.set(km, []);
          this.porMes.get(km).push(f.concepto_id);
          meses.push(f.anio * 12 + f.mes - 1);
        }
      }
      this.inicio = meses.length ? Math.min(...meses) : null;
      const hoy = new Date();
      this.fin = meses.length ? Math.max(...meses, hoy.getFullYear() * 12 + 11) : null;
      this.memo = new Map();
      this.errores = new Map();
      this.enCurso = new Set();
    }

    celda(cid, a, m) {
      const k = k3(cid, a, m);
      if (this.memo.has(k)) {
        const v = this.memo.get(k);
        if (v === ERROR) throw ErrorFormula("Usa una celda que tiene un error.");
        return v || 0;
      }
      let formula;
      if (this.form.has(k)) formula = this.form.get(k);
      else if (this.cuenta.has(cid)) {
        const f = this.celdas.get(k);
        if (f && f.importe !== null && f.importe !== undefined) return f.importe;
        if (this.inicio === null || a * 12 + m - 1 < this.inicio || !this.cuenta.get(cid)) return 0;
        formula = this.cuenta.get(cid);
      } else {
        const f = this.celdas.get(k);
        return f ? (f.importe || 0) : 0;
      }
      if (this.enCurso.has(k)) throw ErrorFormula("Referencia circular: la fórmula acaba usándose a sí misma.");
      this.enCurso.add(k);
      let v;
      try {
        v = calcularFormula(formula, a, m, (ident, aa, mm) => this.valorDe(ident, aa, mm));
      } catch (e) {
        if (!e.esFormula) throw e;
        if (!this.errores.has(k)) this.errores.set(k, e.message);
        this.memo.set(k, ERROR);
        throw e;
      } finally {
        this.enCurso.delete(k);
      }
      this.memo.set(k, v);
      return v;
    }

    valorDe(ident, a, m) {
      if (ident.startsWith("c")) return this.celda(parseInt(ident.slice(1), 10), a, m);
      const enMes = this.porMes.get(`${a}|${m}`) || [];
      if (ident.startsWith("k")) {
        const cat = parseInt(ident.slice(1), 10);
        let filas = [...this.cuenta.keys()].filter((c) => this.catDe.get(c) === cat);
        if (!filas.length) filas = enMes.filter((c) => this.catDe.get(c) === cat);
        return filas.reduce((s, c) => s + this.celda(c, a, m), 0);
      }
      const tipo = ident.slice(2);
      const FALTA = { falta_cargar: ["gasto", "ahorro"], falta_ingresar: ["ingreso"], falta_gasto: ["gasto"], falta_ahorro: ["ahorro"] };
      if (FALTA[tipo]) {
        const tipos = FALTA[tipo];
        return enMes.filter((c) => tipos.includes(this.tipoDe.get(c)) &&
          this.celdas.get(k3(c, a, m)).estado === "previsto").reduce((s, c) => s + this.celda(c, a, m), 0);
      }
      if (tipo.endsWith("_cargado")) {  // solo lo marcado como cargado
        const t = tipo.slice(0, -"_cargado".length);
        return enMes.filter((c) => this.tipoDe.get(c) === t &&
          this.celdas.get(k3(c, a, m)).estado !== "previsto").reduce((s, c) => s + this.celda(c, a, m), 0);
      }
      return enMes.filter((c) => this.tipoDe.get(c) === tipo).reduce((s, c) => s + this.celda(c, a, m), 0);
    }

    calcularTodo() {
      if (this.inicio !== null) {
        for (let n = this.inicio; n <= this.fin; n++) {
          const a = Math.floor(n / 12), m = n % 12 + 1;
          for (const cid of this.cuenta.keys()) {
            try { this.celda(cid, a, m); } catch (e) { if (!e.esFormula) throw e; }
          }
        }
      }
      const claves = [...this.form.keys()].map((k) => k.split("|").map(Number))
        .sort((x, y) => x[1] - y[1] || x[2] - y[2]);
      for (const [cid, a, m] of claves) {
        try { this.celda(cid, a, m); } catch (e) {
          if (!e.esFormula) throw e;
          const k = k3(cid, a, m);
          if (!this.errores.has(k)) this.errores.set(k, e.message);
        }
      }
    }

    valoresFormulas() {
      const out = new Map();
      for (const k of this.form.keys()) {
        const v = this.memo.get(k);
        out.set(k, v === ERROR || v === undefined ? null : v);
      }
      return out;
    }

    valorFila(cid, a, m) {
      try {
        return [this.celda(cid, a, m), null];
      } catch (e) {
        if (!e.esFormula) throw e;
        return [null, this.errores.get(k3(cid, a, m)) || e.message];
      }
    }
  }
  const ERROR = { error: true };

  // ============================================================================================ base de datos
  /** Prepara una base de datos (sql.js) como la deja el programa del PC: tablas y columnas de la contabilidad. */
  function prepararBase(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS categorias (
          id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, tipo TEXT NOT NULL,
          color TEXT, orden INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS conceptos (
          id INTEGER PRIMARY KEY AUTOINCREMENT, categoria_id INTEGER NOT NULL, nombre TEXT NOT NULL,
          orden INTEGER DEFAULT 0, activo INTEGER DEFAULT 1, dia_cargo INTEGER, nota TEXT);
      CREATE TABLE IF NOT EXISTS importes (
          concepto_id INTEGER NOT NULL, anio INTEGER NOT NULL, mes INTEGER NOT NULL, importe REAL,
          formula TEXT, estado TEXT DEFAULT 'real', nota TEXT,
          PRIMARY KEY (concepto_id, anio, mes));
      CREATE TABLE IF NOT EXISTS anios (anio INTEGER PRIMARY KEY, saldo_inicial REAL, nota TEXT);`);
    const cols = new Set(filas(db, "PRAGMA table_info(conceptos)").map((f) => f.name));
    for (const col of ["formula_def", "bloque", "formato", "resumen", "rol", "destacar"]) {
      if (!cols.has(col)) db.run(`ALTER TABLE conceptos ADD COLUMN ${col} TEXT`);
    }
    if (!cols.has("destacar")) {
      for (const [rol, color] of Object.entries(FILAS_DESTACADAS)) db.run("UPDATE conceptos SET destacar=? WHERE rol=?", [color, rol]);
    }
  }

  function filas(db, sql, params) {
    const st = db.prepare(sql);
    try {
      if (params) st.bind(params);
      const out = [];
      while (st.step()) out.push(st.getAsObject());
      return out;
    } finally {
      st.free();
    }
  }

  function tablas(db) {
    const t = {};
    for (const n of ["categorias", "conceptos", "importes", "anios"]) t[n] = filas(db, `SELECT * FROM ${n}`);
    return t;
  }

  /** Crea las filas de cuenta (SALDO INICIAL, TOTALES…) si la contabilidad aún no las tiene. */
  function crearFilasCuenta(db) {
    if (!filas(db, "SELECT 1 FROM categorias LIMIT 1").length) return false;
    if (filas(db, "SELECT 1 FROM categorias WHERE tipo=?", [TIPO_CUENTA]).length) return false;
    const orden = (filas(db, "SELECT MAX(orden) AS o FROM categorias WHERE tipo=?", [TIPO_CUENTA])[0].o || 0) + 1;
    db.run("INSERT INTO categorias (nombre, tipo, color, orden) VALUES (?,?,?,?)", ["Cuenta", TIPO_CUENTA, "#5C6BC0", orden]);
    const cat = filas(db, "SELECT last_insert_rowid() AS id")[0].id;
    const ids = {};
    FILAS_CUENTA.forEach(([nombre, bloque, , formato, resumen, rol], i) => {
      db.run("INSERT INTO conceptos (categoria_id, nombre, activo, bloque, formato, resumen, rol, destacar, orden) " +
        "VALUES (?,?,?,?,?,?,?,?,?)", [cat, nombre, 1, bloque, formato, resumen, rol, FILAS_DESTACADAS[rol] || null, i + 1]);
      ids[nombre] = filas(db, "SELECT last_insert_rowid() AS id")[0].id;
    });
    const nombres = new Nombres(new Datos(tablas(db)));
    for (const [nombre, , formula] of FILAS_CUENTA) {
      db.run("UPDATE conceptos SET formula_def=? WHERE id=?", [aInterno(formula, nombres), ids[nombre]]);
    }
    return true;
  }

  /** FALTA CARGAR = solo los gastos por cargar; la Cuenta ok plus suma aparte el ahorro por cargar (como el PC).
   *  Solo si siguen con la fórmula de siempre antigua. */
  function actualizarFilasCuenta(db) {
    try {
      const nombres = new Nombres(new Datos(tablas(db)));
      const nuevas = Object.fromEntries(FILAS_CUENTA.map((f) => [f[5], f[2]]));
      const antiguas = { falta_cargar: ["=[total:Falta por cargar]"],
        falta_ingresar: ["=[total:Falta por ingresar]", "=[total:Falta por ingresar] + [Cuenta ok plus]",
          "=[SALDO INICIAL] + [total:Falta por ingresar]"],
        cuenta: ["=[TOTAL (Ingresos-gastos)] + [FALTA CARGAR] - [FALTA INGRESAR]",
          "=[TOTAL (Ingresos-gastos)] + [FALTA CARGAR] + [total:Ahorro por cargar] - [FALTA INGRESAR]",
          "=[TOTAL (Ingresos-gastos)] + [FALTA CARGAR] + [total:Ahorro por cargar] - [total:Falta por ingresar]",
          "=[SALDO INICIAL] + [total:Ingresos cargados] - [total:Gastos cargados] + [total:Ahorro]"] };
      for (const [rol, viejas] of Object.entries(antiguas)) {
        const f = filas(db, "SELECT id, formula_def, resumen FROM conceptos WHERE rol=?", [rol])[0];
        if (f && viejas.some((v) => f.formula_def === aInterno(v, nombres))) {
          db.run("UPDATE conceptos SET formula_def=? WHERE id=?", [aInterno(nuevas[rol], nombres), f.id]);
          if (rol === "falta_ingresar" && f.resumen === "suma") db.run("UPDATE conceptos SET resumen='ultimo' WHERE id=?", [f.id]);
        }
      }
    } catch (e) { /* una fila renombrada: se deja como está */ }
  }

  const api = { MESES, MESES_CORTOS, TIPOS, TIPO_CUENTA, TIPOS_TODOS, FILAS_CUENTA, quitarAcentos, redondear, euros,
    importeTxt, numTxt, pctTxt, calcularTexto, esFormula, Nombres, aInterno, aVisible, calcularFormula, Datos,
    Calculadora, prepararBase, tablas, filas, crearFilasCuenta, actualizarFilasCuenta };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Conta = api;
})(typeof window !== "undefined" ? window : globalThis);
