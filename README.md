# GEA · Panel de gestión

Panel web para el supervisor y el administrador de cada empresa. Lee del **Registro central** de su empresa (su Hoja de Google)
las actividades, incidencias y puntos GPS que envía la app GEA, y los muestra en el Panel de gestión (más Personal y Configuración):

| Pantalla | Quién | Qué enseña |
|---|---|---|
| Panel de gestión | supervisor y administrador | Selector Labores / Incidencias / Jornadas: mapa con la ficha de lo elegido, estadísticas y listado (en Incidencias, adjuntos y seguimiento; en Jornadas, horas, jornales y horas extra por empleado y día, y en el mapa el inicio y el fin de cada jornada) |
| Personal | solo administrador | Alta de operarios, supervisores y administradores con su **enlace de acceso y QR**; revocar, reactivar, «Nuevo enlace» (el anterior deja de valer) y cambio de rol; **Auditoría** de la empresa |
| Configuración | supervisor y administrador | Quién está dentro (empresa, nombre, rol), «Comprobar acceso» y «Salir»; reglas de jornada de este navegador |

## Público no es desprotegido

El código de este panel es público (GitHub Pages gratuito lo exige), pero **no lleva ninguna clave ni ningún dato**. La seguridad
vive entera en el servicio de Apps Script: cada petición lleva la empresa y el **token personal** de quien está dentro, y sin un
token válido el servicio no entrega ni una fila. Por eso el panel enseña primero una **pantalla de acceso** y no muestra nada hasta
que el servicio confirma quién es (petición «yo»): un operario no puede entrar, el supervisor ve los datos y el administrador,
además, Personal. Lo que se ve en el navegador solo refleja lo que el servicio ha aceptado: aunque alguien manipule la página, el
servicio vuelve a comprobar el rol en cada petición. El token queda solo en el navegador de esa persona («Salir» lo borra) y, si el
administrador lo revoca, deja de valer al momento.

Es una web **estática** (HTML + JS, sin servidor ni compilación). Funciona en GitHub Pages.

## Publicar en GitHub Pages

1. Sube todo el contenido de esta carpeta a la raíz del repositorio (rama `main`).
2. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `(root)` → Save**.
3. En un minuto la web queda en `https://<tu-usuario>.github.io/<nombre-del-repositorio>/`.

> Con una cuenta gratuita, Pages exige que el repositorio sea **público**: ver «Público no es desprotegido». La página lleva
> `noindex` para que los buscadores no la listen.

## Entrar en el panel

Cada persona entra con **su enlace de acceso** (o el código que lleva dentro), que le da el administrador de su empresa desde
Personal. El enlace abre `alta.html`, una página que no envía nada a ningún sitio: explica cómo pegarlo en la App y, si es supervisor
o administrador, tiene el botón «Entrar en el Panel». También se puede pegar el enlace o el código en la pantalla de acceso.

Formato: `…/alta.html#alta=CÓDIGO`, con CÓDIGO = base64url de `{"v":1,"s":dirección del servicio,"e":empresa,"t":token}` (más
`n`, `m` y `r`: nombre, empresa y rol, solo para mostrarlos). Va tras «#», así que no llega a ningún servidor. Es el mismo formato
que acepta la App en Configuración → Acceso. El primer administrador de cada empresa recibe su enlace del proveedor (Panel de
Superusuario); en las pruebas, del entorno de pruebas.

El servicio es el **multiempresa** («GEA - Servicio multiempresa», código en el repositorio GEA-RegistroWeb, carpeta
`servicio/multiempresa`). Operaciones que usa el panel: `yo`, `leer`, `estado` (seguimiento, firmado con el nombre del token),
`usuarios` y `auditoria` (estas dos, solo administrador).

Detalles de lectura: el servicio devuelve como máximo 3 días por petición; el panel pide los días de 3 en 3 y guarda en memoria lo ya leído
(el día en curso se vuelve a pedir pasado un minuto, y cada 2 minutos se refresca solo).

## Duraciones exactas (recomendado)

El servicio de lectura no devuelve la duración de cada actividad. Mientras tanto el panel la **estima** con el último punto GPS de la actividad.
Para tenerla exacta, ver `servicio/LEEME.md` (una línea en `leer()`).

## Cómo se calculan los indicadores

- **Jornada** = actividad «Inicio Jornada» de cada empleado y día (si no existe, la suma de sus labores).
- **Jornal** = jornada con el mínimo de horas configurado (por defecto 5 h). **Extra** = tiempo a partir de la hora de fin (por defecto 17:00). Ambos se cambian en Configuración.
- **Distancia** = suma de los km de la jornada. **Superficie** = suma de las hectáreas de las labores (el almuerzo no cuenta).
- Las filas con «Datos de prueba = Sí» se incluyen o no según Configuración (hoy todo lo que hay en el Registro es de prueba).

## Modo demostración

En Configuración se puede activar el modo demostración: datos inventados, sin conexión, para ver cómo queda.

## Estructura

```
index.html        página única (menú + vistas)
css/panel.css     estilos (identidad GEA)
js/util.js        utilidades (fechas, escapado de texto, colores)
js/acceso.js      acceso personal: pantalla de entrada, enlace/código de alta, peticiones con empresa + token
js/api.js         lectura del servicio y caché por día
js/personal.js    pestaña Personal (solo administrador): altas con enlace y QR, revocar, rotar, rol y Auditoría
alta.html         página de los enlaces de acceso (qué hacer con el enlace en la App o el Panel)
js/datos.js       labores, duraciones, jornadas, extras, estado de cada empleado
js/vistas.js      pantallas y mapa (Leaflet)
js/main.js        estado, navegación y eventos
js/demo.js        datos de ejemplo
servicio/LEEME.md notas del servicio ANTIGUO (claves compartidas), vigente hasta el paso a producción
```

Generador de QR: qrcode-generator (se carga desde unpkg, como Leaflet).

Mapas: Leaflet + imágenes de ortofoto del PNOA (IGN), Esri World Imagery y OpenStreetMap, con dos capas opcionales del Catastro: Parcelas (con su referencia) y Cultivos (subparcelas) (se cargan desde Internet).

## Pendiente (Fase 2)

- Reparto de horas por parcela y subparcela (el mapa ya muestra las parcelas del Catastro como imagen; falta importarlas como polígonos).
- Costes por labor y rendimiento (la app no recoge todavía precios por hora ni pesos de cosecha).
- Informes descargables.
