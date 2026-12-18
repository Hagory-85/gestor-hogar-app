# JD - Gestor Hogar para iPad y iPhone

Es una «app web»: se instala desde Safari en la pantalla de inicio, se abre a pantalla completa con su icono y
funciona sin internet. Trabaja con **tu misma base de datos (`facturas.db`)** guardada en iCloud Drive. Al abrirla,
el iPad lee el archivo entero y trabaja con él sin enviarlo a ningún servidor. Al guardar, vuelve a iCloud.

## Qué hace esta primera versión

- **Abrir** `facturas.db` desde iCloud Drive (o desde cualquier sitio de la app Archivos).
- **Año**: la tabla del año completo, como en el PC y en el mismo orden que la Excel. Tiene las filas de cuenta
  (SALDO INICIAL, TOTAL, Cuenta ok plus, plan de ahorro…), un mapa de calor, categorías que se pliegan al
  tocarlas, «Contar lo previsto» y «Lo cargado en rojo».
  - **Toca una casilla** para cambiarla. Admite un importe, una operación (`12,5 + 3`) o una **fórmula con
    nombres** (`=[Tarjeta David] + [Tarjeta Andrea]`, `=SUMA([Luz|ene:jun])`…), igual que en el PC. El
    resultado se ve antes de guardar, y el desplegable «Añadir una referencia…» te escribe los nombres.
  - En la misma ventana: **Cargado / Previsto** y la **nota**.
  - **Mantén pulsada** una casilla para pasarla de cargado a previsto o al revés.
  - En las filas de cuenta puedes cambiar un mes a mano o devolverlo a su fórmula de siempre.
- **Mes · marcar lo cargado**: lo de cada mes, con un botón redondo para marcar lo que ya te han cargado (✓) o
  dejarlo como previsto (○). Arriba ves lo que falta por cargar e ingresar, la Cuenta ok plus y el TOTAL de ese
  mes. Se puede filtrar por «Falta por cargar» o «Cargado».
- **Deshacer y rehacer** (↶ ↷; con teclado, ⌘Z y ⇧⌘Z).
- **Guardar** (o ⌘S con teclado). Ver más abajo.
- **Copia en el iPad**: cada cambio queda guardado en el propio iPad. Si cierras la app sin guardar en iCloud, al
  volver sigues donde lo dejaste, y el botón **Guardar** sale en amarillo («● Guardar») para recordártelo.

Facturas, Nóminas, Renta y Estadísticas salen en gris: llegarán en la siguiente versión. Los cálculos son los
mismos que en el programa del PC (están comprobados uno a uno contra él).

## 1. Poner la base de datos en iCloud Drive (una vez, en el PC)

1. Instala **iCloud para Windows** (Microsoft Store) y activa iCloud Drive. Aparece la carpeta **iCloud Drive**
   en el Explorador de archivos.
2. Cierra *JD - Gestor Hogar*. Crea dentro de iCloud Drive una carpeta, por ejemplo `Gestor Hogar`, y **mueve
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
   `conta.js`, `sw.js`, `manifest.webmanifest` y los tres `icono-….png`) → *Commit changes*.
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
| `sw.js` | Para que funcione sin internet |
| `manifest.webmanifest`, `icono-*.png` | Nombre e icono en la pantalla de inicio |
