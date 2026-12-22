# Gestor Hogar para iPad y iPhone

Es una «app web»: se instala desde Safari en la pantalla de inicio, se abre a pantalla completa con su icono y
funciona sin internet. Trabaja con **tu misma base de datos (`facturas.db`)** guardada en iCloud Drive. Al abrirla,
el iPad lee el archivo entero y trabaja con él sin enviarlo a ningún servidor. Al guardar, vuelve a iCloud.

## Qué hace

- **Abrir** `facturas.db` desde iCloud Drive (o desde cualquier sitio de la app Archivos).
- **Año**: la tabla del año completo, como en el PC y en el mismo orden que la Excel. Tiene las filas de cuenta
  (SALDO INICIAL, TOTAL, Cuenta ok plus, plan de ahorro…), un mapa de calor, categorías que se pliegan al
  tocarlas, «Contar lo previsto», «Lo cargado en rojo» y «Totales: restar lo cargado» (los totales y subtotales enseñan solo lo que falta por cargar, y bajan cada vez que marcas algo como cargado).
  - **Toca una casilla** para cambiarla. Admite un importe, una operación (`12,5 + 3`) o una **fórmula con
    nombres** (`=[Tarjeta David] + [Tarjeta Andrea]`, `=SUMA([Luz|ene:jun])`…), igual que en el PC. El
    resultado se ve antes de guardar, y el desplegable «Añadir una referencia…» te escribe los nombres.
  - En la misma ventana: **Cargado / Previsto** y la **nota**.
  - **Mantén pulsada** una casilla para pasarla de cargado a previsto o al revés.
- **Mes · marcar lo cargado**: lo de cada mes, con un botón redondo para marcar lo que ya te han cargado (✓).
  Arriba ves lo que falta por cargar e ingresar, la Cuenta ok plus y el TOTAL de ese mes.
- **Facturas**: todas, agrupadas por mes, con filtros por año, por tipo de suministro y «Sin pagar», y un
  buscador. Arriba ves el total pagado, el gasto al mes de media y lo que está sin pagar. Avisa de los
  **periodos sin factura**. El botón rojo «Sin pagar» marca la factura como pagada.
  - **Toca una factura** para ver o cambiar todos sus datos y su desglose. Con «+ Nueva factura» añades una a
    mano.
  - Los PDF se quedan en el PC: el iPad muestra dónde está cada uno.
- **Nóminas**: por años, con el neto, el bruto, el IRPF (y el % sobre el bruto) y la Seguridad Social. Avisa de
  los **meses en los que falta una nómina**. Al tocar una nómina ves y cambias sus datos, con los conceptos de
  la nómina.
- **Renta**: una tarjeta por declaración, con el resultado (a devolver o a ingresar), la cuota líquida, las
  retenciones y el tipo efectivo. Un botón marca la devolución como cobrada (o el pago como hecho). Al tocarla
  ves y cambias todos sus datos, con las casillas y los pagadores.
- **Estadísticas**: **tus diagramas guardados en el PC** (los de «Mis diagramas»), con los mismos números que en
  el programa. Arriba de cada diagrama cambias el tipo (columnas, apiladas, barras, líneas, áreas, quesito,
  rosco), cómo agrupar (meses, trimestres, años, meses comparando años, solo el total), el periodo, «Media al
  mes», «Acumulado», «Contar lo previsto», «Facturas por días» y «Ver importes».
  - **Toca una columna o un trozo** para ver su valor. Debajo están los números.
  - **Configurar**: marca qué datos ver, mezclando contabilidad, facturas, nóminas y renta. Ordénalos y elige si
    cada uno va en **columna o en línea**.
  - **Guardar**, guardar como uno nuevo, cambiar el nombre o borrar. Se guarda en la misma base de datos, así
    que lo verás también en el PC.
- **Deshacer y rehacer** de todo (↶ ↷; con teclado, ⌘Z y ⇧⌘Z).
- **Guardar** (o ⌘S con teclado). Ver más abajo.
- **Copia en el iPad**: cada cambio queda guardado en el propio iPad. Si cierras la app sin guardar en iCloud, al
  volver sigues donde lo dejaste, y el botón **Guardar** sale en amarillo («● Guardar») para recordártelo.

Los cálculos son los mismos que en el programa del PC (comprobados uno a uno contra él).

## Actualizar la app (cuando hay una versión nueva)

En GitHub, entra en tu repositorio → *Add file → Upload files* → arrastra **todos** los archivos de la versión
nueva → *Commit changes*. Sustituye los que tienen el mismo nombre y añade los nuevos. Al minuto o dos, abre la
app en el iPad con internet: se pone al día sola. Si ves la versión anterior, ciérrala del todo y ábrela otra
vez.

## 1. Poner la base de datos en iCloud Drive (una vez, en el PC)

1. Instala **iCloud para Windows** (Microsoft Store) y activa iCloud Drive. Aparece la carpeta **iCloud Drive**
   en el Explorador de archivos.
2. Cierra *Gestor Hogar*. Crea dentro de iCloud Drive una carpeta, por ejemplo `Gestor Hogar`, y **mueve
   ahí `facturas.db` junto con la carpeta `pdfs`** (los PDF de las facturas, nóminas y renta van siempre al lado
   de la base de datos).
3. Abre el programa → *Datos → Abrir o crear base de datos* → elige `iCloud Drive\Gestor Hogar\facturas.db`. El
   programa se acuerda de ella para las próximas veces.

## 2. Publicar la app (una vez)

Para poder instalarla, la app tiene que estar en una dirección **https**. Lo más sencillo y gratis es GitHub
Pages. Ahí solo se publica el programa (estos archivos), **no tus datos**: la base de datos nunca sale de tu
iPad ni de tu iCloud.

1. En github.com, *New repository* → nombre `gestor-hogar-app` → **Public** → *Create*. (GitHub Pages gratis
   necesita que el repositorio sea público.)
2. *Add file → Upload files* → arrastra **todos los archivos de esta carpeta** (`index.html`, `app.js`,
   `conta.js`, `docs.js`, `vistas.js`, `sw.js`, `manifest.webmanifest` y los tres `icono-….png`) → *Commit
   changes*.
3. *Settings → Pages* → *Build and deployment*: *Deploy from a branch*, rama `main`, carpeta `/ (root)` → *Save*.
4. Al minuto o dos, tu app está en `https://TU-USUARIO.github.io/gestor-hogar-app/`.

(Cualquier otro sitio con https sirve igual, por ejemplo Netlify o Cloudflare Pages.)

## 3. Instalarla en el iPad y en el iPhone

1. Abre esa dirección en **Safari**.
2. Toca **Compartir** (□↑) → **Añadir a pantalla de inicio** → *Añadir*.
3. Ábrela desde su icono **una vez con internet**: así se guarda en el iPad la parte de SQLite (unos 600 KB), y
   después funciona sin conexión.

## 4. Usarla

1. **Abrir la base de datos…** → *Explorar* → *iCloud Drive* → `Gestor Hogar` → `facturas.db`.
2. Trabaja: Año, Mes, marcar lo cargado…
3. **Guardar** → en el menú de compartir, **Guardar en Archivos** → *iCloud Drive* → `Gestor Hogar` → *Guardar*
   → **Reemplazar**. Si en vez de reemplazar te deja `facturas 2.db`, borra el viejo y renombra el nuevo a
   `facturas.db` (si no, el PC seguirá abriendo el viejo).
4. En el PC, abre el programa como siempre: ya lo tiene todo.

### Muy importante: no cambies cosas en dos sitios a la vez

El archivo es uno solo. Si cambias algo en el iPad y algo en el PC sin guardar entre medias, **el que se guarde
el último pisa al otro**. La forma segura de trabajar:

- Antes de empezar en el iPad: cierra el programa del PC y deja que iCloud sincronice.
- Al terminar en el iPad: **Guardar** en iCloud. Luego ya puedes abrir el PC.
- Si abres un `facturas.db` de iCloud **distinto** del que abriste la otra vez (porque lo cambiaste en el PC) y
  en el iPad tienes cambios sin guardar, la app te avisa y te deja elegir con cuál quedarte.

## Para no depender de internet ni la primera vez (opcional)

La app carga SQLite (sql.js 1.12.0) de cdnjs. Si prefieres tenerlo con la app, descarga estos dos archivos y
súbelos a una carpeta `lib` dentro del repositorio:

- `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/sql-wasm.js`
- `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/sql-wasm.wasm`

La app usa primero `lib/` y, si no está, cdnjs.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | La app: pantallas y aspecto (claro u oscuro, según el iPad) |
| `app.js` | Abrir y guardar, la copia en el iPad, Año, Mes, el editor de casillas, deshacer |
| `conta.js` | Los cálculos de la contabilidad (fórmulas, filas de cuenta, resumen del año): los mismos que el PC |
| `docs.js` | Facturas, nóminas y renta (campos, huecos) y el cálculo de las estadísticas: los mismos que el PC |
| `vistas.js` | Las pantallas de Facturas, Nóminas, Renta y Estadísticas (fichas, diagramas, configurador) |
| `sw.js` | Para que funcione sin internet |
| `manifest.webmanifest`, `icono-*.png` | Nombre e icono en la pantalla de inicio |
