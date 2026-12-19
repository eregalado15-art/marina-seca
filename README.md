# Marina seca · gestión

Web app para gestionar una marina seca de motos acuáticas. Sustituye al Excel de la marina: clientes, embarcaciones, plazas, contratos en PDF, cobros, morosos, incidencias, cola de botaduras y estadísticas. Funciona en el móvil y la pueden usar varias personas a la vez. Toda la app, incluido el acceso, tiene de fondo agua de mar animada con reflejos del sol (WebGL con three.js, un único lienzo compartido; menos resolución en móvil y fotograma fijo si el sistema pide reducir movimiento).

## Funcionalidades

| Módulo | Qué hace |
|---|---|
| **Inicio** | Resumen del día: botaduras en cola, motos en el agua, plazas libres, deuda vencida, contratos sin firmar y actividad del equipo. |
| **Botaduras** | Cola de solicitudes de uso de la embarcación por día, **ordenada por hora de petición**. Estados: pendiente, confirmada, en el agua, retirada, no presentado (con penalización opcional de 50 €) y anulada. Avisa si el cliente tiene deuda vencida (según contrato, no puede pedir botadura). |
| **Portada pública (solicitud de botadura sin login)** | La raíz `/` abre siempre en el formulario de solicitud, en español por defecto (también `/solicitar-botadura` y el antiguo `/solicitar-botada`). Muestra nombre, ubicación, teléfono y aviso de privacidad (`/privacidad`), el horario de hoy, la antelación mínima, el plazo de confirmación telefónica (fuera de horario avisa de que se confirma al abrir) y la tabla de temporadas con la vigente resaltada. Día y hora se eligen entre franjas de 30 min dentro del horario de la fase vigente (viene marcado el «siguiente hueco orientativo»); el servidor rechaza horas fuera de horario o sin antelación. La solicitud queda **por validar**: el personal confirma por teléfono y la asigna a su cliente en Botaduras; nunca se confirma sola. Anti-spam: campo trampa, tiempo mínimo, 5 envíos por IP y hora, máximo 60 días vista. Fases, antelación y plazo se editan en **Ajustes › Portada y horarios** (todo el personal); los datos del negocio y el texto de privacidad, solo administradores. Lógica común en `shared/schedule.js` (zona horaria Europe/Madrid). |
| **Acceso del personal** | En `/acceso` (enlace discreto en el pie de la portada); el panel está en `/panel`. Botón para mostrar la contraseña, bloqueo de 15 min tras 5 intentos fallidos por email (20 por IP) y recuperación de contraseña: con `SMTP_URL` (y `MAIL_FROM`) se envía un enlace por email; sin correo, la petición aparece a los administradores en Ajustes › Usuarios, que crean un enlace de 24 h y lo pasan por WhatsApp. `PUBLIC_URL` fija el dominio de los enlaces. |
| **Modo demo y notas ⓘ** | Con `SEED_DEMO=1` (o `DEMO_MODE=1`) sale un banner inicial que explica la demo. Las notas ⓘ tienen paginación «‹ Nota 3 de 12 ›», índice de notas de la pantalla (botón «Notas») y en el móvil salen como hoja inferior que deja ver el formulario. |
| **Clientes** | Búsqueda por nombre, DNI, teléfono, email, matrícula, HIN o plaza. **Alta rápida**: cliente, embarcación, plaza y contrato en un solo formulario. Ficha con embarcaciones, autorizados, contratos, cargos, incidencias y botaduras. |
| **Autorizados** | Autorizaciones a terceros: quién puede usar cada embarcación, con DNI, titulación, embarcación concreta o todas, fechas de validez, firma del titular y revocación. Al superar los usuarios incluidos genera el cargo de «Usuario adicional». En la cola de botaduras se elige quién viene y se avisa si su autorización no está vigente o le falta documentación. Salen en el Anexo I del contrato. |
| **Documentación** | Archivos (PDF o foto, también con la cámara del móvil) por embarcación (permiso de navegación, seguro…), propietario (DNI, licencia…) y autorizado (DNI, licencia, autorización firmada), con fecha de caducidad. Lista de lo que falta, está caducado o caduca en 30 días. Marca sola la «documentación completa» del contrato. |
| **Estado del mar** | Viento, rachas, olas, periodo, temperatura del agua y previsión por horas y 7 días en la ubicación GPS del móvil (o, si no se permite, en las coordenadas de la marina). Indicador «apto / precaución / no recomendable» con umbrales configurables, que también aparece en Inicio y en Botaduras. Datos de Open-Meteo (gratuito solo para uso no comercial; para uso comercial, pon la clave de pago en Ajustes u `OPEN_METEO_API_KEY`). |
| **Plazas** | Mapa por zonas, configurable por el administrador: crear zonas (marina seca, indoor, plataforma…), añadir plazas en bloque (prefijo + rango), renombrarlas, marcarlas como propias, taller o bloqueadas. |
| **Contratos** | Contrato por temporada con plan + servicios adicionales + líneas libres. **PDF generado a partir de la plantilla de la marina**, con datos rellenados, casillas marcadas, dibujos de inspección, cláusulas, Anexo I (autorizados) y Anexo II (domiciliación). También se puede descargar en blanco. |
| **Cobros** | Cargos (cuota del contrato, servicios extra, penalizaciones) con facturado/enviado/pagado, cobros parciales y forma de pago. |
| **Morosos** | Clientes con deuda vencida, días de retraso, marca de incumplimiento grave (> 30 días, configurable) y recordatorio por WhatsApp o email con un toque. |
| **Incidencias** | Accidentes, daños, averías e infracciones leves y graves. Avisa al llegar a 2 infracciones leves (a la 3ª el contrato permite la expulsión). |
| **Ayuda y formación** | Manual de cada pantalla con capturas numeradas (datos ficticios), pasos a paso y consejos, y **PDF de formación descargable** (`/api/help.pdf`). Junto a tarjetas, gráficas, columnas y campos hay un icono ⓘ que explica qué es, qué significa y para qué sirve (ratón en ordenador, toque en móvil) y enlaza a la ayuda. Todos los textos están en `shared/help.js`; las capturas se regeneran con `node scripts/helpshots.mjs` (servidor demo en :3111). |
| **Idioma (ES / EN)** | Selector de idioma en la pantalla de acceso y en el menú lateral. Español por defecto; la elección se recuerda en cada dispositivo (localStorage `marina_lang`) y se aplica sin recargar la página; también `?lang=en`. En español las fechas salen como 17/12/2026 y las horas como 15:00. Traduce toda la interfaz, el formulario público de botadura, la ayuda, los iconos ⓘ y el PDF de formación (`/api/help.pdf?lang=en`). Los textos fuente están en español dentro de `t('…')` y su traducción en `client/src/i18n/en.js`; la ayuda en inglés está en `shared/help.en.js` y sus capturas en `client/public/help/en/` (`node scripts/helpshots.mjs en`). El contrato PDF y los datos introducidos por el usuario no se traducen. |
| **Estadísticas** | Facturación y cobros por mes, botaduras por mes y día de la semana, ingresos por plan y servicio, servicios extra, ocupación por zona, clientes que más navegan, incidencias, formas de pago y marcas. |
| **Ajustes** | Datos de la empresa y logo, temporada, tarifas y servicios, texto de las cláusulas y horarios del contrato, usuarios con rol (administrador / personal). |

## Puesta en marcha

Requisitos: Node.js 20 o superior.

```bash
npm run install:all
npm run demo          # compila el frontend y arranca con datos FICTICIOS de demostración
```

Abre http://localhost:3001 y entra con:

- Administrador: `admin@marina.local` / `admin1234`
- Personal (demo): `marinero@marina.local` / `marina1234`

Cambia las contraseñas en **Ajustes**. Si defines `ADMIN_EMAIL` y `ADMIN_PASSWORD`, en cada arranque se crea o restablece ese administrador con esa contraseña (útil para recuperar el acceso).

### Desarrollo

```bash
npm run dev:server    # API en :3001 con recarga
npm run dev:client    # Vite en :5173, redirige /api al servidor
```

### Importar el Excel actual

```bash
npm run import:excel -- /ruta/EXCEL_MARINA_SECA_2026.xlsx --season 2026 --dry-run   # simulación
npm run import:excel -- /ruta/EXCEL_MARINA_SECA_2026.xlsx --season 2026             # importación real
```

Lee la hoja `BBDD` (una fila por CASILLA) y crea plazas, clientes (sin duplicar por DNI), embarcaciones, autorizados, contratos con sus líneas (plan, indoor, lavado, taquilla, plataforma, pack completo) y, según FACTURADO / FAC.PAGADA, los cargos y pagos. Las filas `PROPIA` quedan como plazas propias; las `LIBRE`, como libres. Si el TOTAL del Excel no coincide con la suma (descuentos), añade una línea de ajuste.

> Los ficheros `.xlsx` y `.docx` están en `.gitignore`: no subas datos reales de clientes al repositorio.

### Almacenamiento de archivos

Por defecto los documentos se guardan en `server/data/uploads` (cámbialo con `UPLOAD_DIR`, que en producción debe apuntar a un disco persistente). Para S3 o compatibles (AWS, Cloudflare R2, Backblaze, MinIO): `STORAGE=s3`, `S3_BUCKET`, `S3_REGION` (o `auto`), `S3_ENDPOINT` si no es AWS, `S3_ACCESS_KEY_ID` y `S3_SECRET_ACCESS_KEY`. En la demo gratuita de Render los archivos se pierden al reiniciar.

## Arquitectura

- **server/**: Node.js + Express + SQLite (`better-sqlite3`). Sesiones con cookie httpOnly y contraseñas con bcrypt. PDF con `pdfkit`.
  - `src/db.js`: esquema.
  - `src/index.js`: API REST.
  - `src/pdf.js`: contrato.
  - `src/seed.js`: datos iniciales y demo.
  - `src/import-excel.js`: importador.
  - `src/default-clauses.md`: cláusulas por defecto.
- **client/**: React + Vite, sin librerías de UI. Diseño pensado primero para el móvil, con barra inferior en el teléfono y menú lateral en el ordenador. Instalable como app (manifest). Las pantallas de botaduras e inicio se refrescan solas para ver los cambios de otros usuarios.
- **Dockerfile**: imagen única. La base de datos va en el volumen `/data`.

```bash
docker build -t marina-seca .
docker run -p 3001:3001 -v marina-data:/data -e ADMIN_PASSWORD='cambia-esto' marina-seca
```

### Demo pública en Render (gratis)

El repo incluye `render.yaml` (runtime Node, sin Docker). En Render, ve a **New → Blueprint**, elige este repositorio y escribe las contraseñas `ADMIN_PASSWORD` y `DEMO_STAFF_PASSWORD`. En el plan gratuito el servicio se duerme tras unos 15 minutos sin uso, así que la primera visita tarda unos 50 segundos. El disco no es persistente: en cada arranque se regeneran los datos ficticios. No metas datos reales en la demo.

Para producción, pon la app detrás de HTTPS (Caddy, Nginx, Railway, Render, Fly.io…). Con `NODE_ENV=production`, la cookie de sesión es `secure`. SQLite basta para una marina con varios usuarios. Si se quiere PostgreSQL, el acceso a datos está concentrado en `index.js`.

## Próximos pasos sugeridos

- Envío de recordatorios y facturas por email (SMTP) y WhatsApp Business API.
- Facturas con numeración legal y exportación a la gestoría o contabilidad.
- Firma electrónica del contrato y subida de fotos de daños e incidencias.
- Portal del cliente para pedir botaduras desde su móvil (la cola ya está preparada para ello).
