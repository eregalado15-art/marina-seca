// =====================================================================
// AYUDA Y FORMACIÓN · fuente única de verdad
// De este fichero salen: la sección Ayuda de la app, el PDF de formación
// y los iconos «i» que hay junto a cada tarjeta, gráfica e indicador.
// Si cambias un texto aquí, cambia en los tres sitios a la vez.
//
// Cada apartado (section) tiene:
//   id, title, icon, route      → dónde está en la app
//   intro                       → párrafos de explicación general
//   shot                        → captura de pantalla ilustrativa (client/public/help/<id>.png)
//   items                       → elementos numerados; su «key» es la que usa el icono «i»
//       { key, title, what (qué es), means (qué significa / cómo se lee), use (para qué sirve) }
//   steps                       → «Cómo se hace…»: tareas paso a paso
//   tips                        → consejos y avisos
// =====================================================================

export const HELP_TITLE = 'Manual de uso y formación';
export const HELP_SUBTITLE = 'Gestión de marina seca';

export const HELP_SECTIONS = [
  {
    id: 'primeros-pasos',
    title: 'Primeros pasos',
    icon: '🚀',
    route: null,
    intro: [
      'Esta aplicación sustituye al Excel de la marina seca. Reúne en un solo sitio a los clientes y sus embarcaciones, las plazas, los contratos en PDF, los cargos y cobros, los morosos, las incidencias, la cola de botaduras, la documentación, las autorizaciones a terceros, el estado del mar y las estadísticas.',
      'Funciona en el ordenador, en la tablet y en el móvil, y la pueden usar varias personas a la vez. Lo que hace un compañero aparece en las pantallas de los demás en unos segundos, sin recargar.',
      'En el ordenador el menú está a la izquierda. En el móvil hay una barra abajo con lo más usado (Inicio, Botaduras, Clientes y Cobros) y el resto está en «Más».',
      'Junto a casi todos los elementos verás un icono ⓘ. Pasa el ratón por encima (o tócalo en el móvil) y te explicará qué es, qué significa y para qué sirve. Desde ahí puedes saltar al apartado de este manual.',
    ],
    items: [
      { key: 'general.roles', title: 'Usuarios y permisos', what: 'Cada persona del equipo entra con su propio email y contraseña. Hay dos tipos de usuario: Administrador y Personal.', means: 'El Personal puede gestionar botaduras, clientes, contratos, cobros e incidencias. Solo el Administrador cambia tarifas, plazas, zonas, usuarios, el texto del contrato y los ajustes de la empresa.', use: 'Da a cada trabajador su usuario: así el registro de «Actividad reciente» dice quién ha hecho cada cosa.' },
      { key: 'general.sync', title: 'Trabajo en equipo en tiempo real', what: 'Las pantallas de Inicio y Botaduras se actualizan solas cada 15-20 segundos.', means: 'Si un compañero bota una moto desde el móvil en la rampa, en la oficina se ve al momento.', use: 'Deja abierta la cola de botaduras en un móvil o tablet en la rampa y otra en la oficina.' },
      { key: 'general.install', title: 'Instalar como app en el móvil', what: 'La web se puede añadir a la pantalla de inicio del móvil y se abre como una app.', means: 'En iPhone: Safari › Compartir › «Añadir a pantalla de inicio». En Android: Chrome › menú ⋮ › «Instalar aplicación».', use: 'Acceso con un toque, a pantalla completa, sin barra del navegador.' },
      { key: 'general.info', title: 'Iconos ⓘ de ayuda', what: 'El círculo con una «i» que acompaña a tarjetas, gráficas, columnas y campos.', means: 'En ordenador se abre al pasar el ratón. En móvil, al tocarlo. Se cierra tocando fuera o con la tecla Esc.', use: 'Resolver dudas sin salir de la pantalla en la que estás trabajando.' },
    ],
    tips: [
      'Los datos que ves en la demo son inventados. En la instalación real se cargan con el importador del Excel.',
      'La sesión dura 30 días en cada dispositivo. Usa «Salir» (abajo en el menú) en ordenadores compartidos.',
    ],
  },
  {
    id: 'acceso',
    title: 'Portada pública y acceso del personal',
    icon: '🔑',
    route: '/',
    shot: { file: 'acceso.jpg', mobile: true },
    intro: [
      'La raíz de la web es la portada pública: siempre abre en el formulario de solicitud de botadura, en español por defecto. Arriba están el nombre de la marina, su ubicación y su teléfono; debajo, el horario de hoy, la antelación mínima, el plazo de confirmación y la tabla de temporadas.',
      'Los clientes no necesitan usuario: su solicitud llega a Botaduras como «por validar» y el personal la confirma por teléfono y la casa con la ficha del cliente. Nunca se confirma sola. El enlace /solicitar-botadura sigue funcionando.',
      'El personal entra por el enlace discreto «Acceso personal» del pie de la portada (o directamente en /acceso).',
    ],
    items: [
      { key: 'portada.business', title: 'Identidad de la marina', what: 'Nombre, ubicación (con enlace al mapa si se configura), teléfono de contacto y selector de idioma.', means: 'Se cambian en Ajustes › Portada y horarios. El enlace al aviso de privacidad está en el pie.', use: 'Que el cliente sepa con quién habla y pueda llamar con un toque.' },
      { key: 'portada.today', title: 'Horario de hoy, antelación y confirmación', what: 'Indica si ahora está abierto y el horario de botaduras de hoy, la antelación mínima y en cuántos minutos se confirma por teléfono.', means: 'Fuera de horario avisa de que la confirmación llegará al abrir, con el día y la hora.', use: 'Ajustar las expectativas del cliente antes de pedir.' },
      { key: 'acceso.form', title: 'Formulario de solicitud', what: 'Nombre y apellidos, día y hora, teléfono con prefijo y, opcionalmente, matrícula o plaza y comentarios.', means: 'El turno del cliente cuenta desde el envío. Si repite la solicitud para el mismo día con el mismo teléfono, se actualiza la anterior en lugar de duplicarse.', use: 'Que el cliente pida su botadura a cualquier hora sin llamar.' },
      { key: 'portada.slots', title: 'Día y franja horaria', what: 'Lista de días con botaduras y botones de media hora dentro del horario de ese día.', means: 'Viene marcado el siguiente hueco orientativo. Las horas sin la antelación mínima salen tachadas y no se pueden elegir; el servidor también lo comprueba.', use: 'Evitar peticiones fuera de horario.' },
      { key: 'acceso.aviso', title: 'Aviso de no confirmación', what: 'Recuadro amarillo: «La solicitud de botadura no implica confirmación por posibles motivos de volumen, clima, autorizaciones o motivos externos a la empresa».', means: 'Aparece antes de enviar y en la pantalla de «Solicitud recibida».', use: 'Deja claro al cliente que la marina debe confirmar la botadura.' },
      { key: 'acceso.spam', title: 'Protección contra abusos', what: 'Campo trampa invisible, tiempo mínimo de relleno, máximo 5 envíos por conexión y hora y como mucho 60 días vista.', means: 'Los robots no llegan a crear solicitudes; una persona normal nunca lo nota.', use: 'Evitar que la agenda se llene de basura.' },
      { key: 'portada.seasons', title: 'Horario por temporadas', what: 'Tabla con cada fase (alta, media, baja…), sus fechas, horas y días de la semana.', means: 'La fase vigente según la fecha de hoy se resalta sola.', use: 'Que el cliente vea cuándo puede salir el resto del año.' },
      { key: 'acceso.staff', title: 'Acceso del personal', what: 'Email y contraseña, con botón «Mostrar» para ver lo que escribes y enlace «¿Has olvidado tu contraseña?».', means: 'Tras 5 intentos fallidos el acceso se bloquea 15 minutos. La recuperación envía un enlace por email si hay correo configurado; si no, avisa a los administradores en Ajustes › Usuarios.', use: 'Entrar de forma segura y recuperar el acceso sin depender de nadie.' },
    ],
    steps: [
      { title: 'Cómo entra el personal', list: ['En la portada, pulsa «Acceso personal» (pie de página) o abre /acceso.', 'Escribe tu email y contraseña; «Mostrar» te deja comprobarla.', 'Pulsa «Entrar». Si la olvidas, pulsa «¿Has olvidado tu contraseña?».'] },
    ],
  },
  {
    id: 'inicio',
    title: 'Inicio (panel del día)',
    icon: '⌂',
    route: '/panel',
    shot: { file: 'inicio.jpg' },
    intro: [
      'Resumen de un vistazo de lo que pasa hoy y del dinero de la temporada. Cada tarjeta es un botón: al pulsarla te lleva a la pantalla donde se gestiona ese asunto.',
      'Arriba aparece el estado del mar de hoy para la zona de la marina o de tu ubicación.',
    ],
    items: [
      { key: 'inicio.wx', title: 'Franja del estado del mar', what: 'Resumen del viento, rachas y olas previstos para hoy entre las 10 y las 19 h.', means: 'Verde: apto. Naranja: salir con precaución. Rojo: no recomendable. Los umbrales se configuran en Ajustes.', use: 'Saber de un vistazo si conviene avisar a los clientes antes de botar.' },
      { key: 'inicio.launches', title: 'Botaduras pendientes hoy', what: 'Número de solicitudes de hoy que aún están en cola (pendientes o confirmadas). Debajo, cuántas motos hay en el agua.', means: 'Es la carga de trabajo que queda en la rampa para hoy.', use: 'Organizar al personal de la grúa. Pulsa para ir a la agenda.' },
      { key: 'inicio.web', title: 'Solicitudes web por validar', what: 'Peticiones enviadas por clientes desde el formulario público que nadie ha revisado aún.', means: 'Mientras no se validen no entran en la cola. Solo aparece si hay alguna.', use: 'Revisarlas cuanto antes para respetar el orden de petición.' },
      { key: 'inicio.spaces', title: 'Plazas libres', what: 'Plazas activas que no tienen embarcación ni están bloqueadas, propias o en taller.', means: 'Debajo: porcentaje de ocupación y total de plazas.', use: 'Saber si puedes aceptar clientes nuevos y en qué zona.' },
      { key: 'inicio.incidents', title: 'Incidencias abiertas', what: 'Accidentes, daños, averías o infracciones que no están cerradas.', means: 'En rojo si hay alguna pendiente.', use: 'Hacer seguimiento hasta cerrarlas (reparar, cobrar, avisar al seguro…).' },
      { key: 'inicio.docs', title: 'Documentación pendiente', what: 'Embarcaciones o clientes a los que les falta un documento obligatorio o lo tienen caducado.', means: 'Se calcula con permiso de navegación, seguro, DNI y licencia del propietario.', use: 'Pedir los papeles antes de que el cliente quiera navegar.' },
      { key: 'inicio.auth', title: 'Autorizaciones sin firmar / caducadas', what: 'Personas autorizadas por un titular cuya autorización no está firmada o ya ha vencido.', means: 'Esas personas no deberían usar la embarcación hasta regularizarlo.', use: 'Reclamar la firma o la renovación al titular.' },
      { key: 'inicio.clients', title: 'Clientes activos', what: 'Número de clientes dados de alta y no marcados como baja.', means: 'Incluye clientes sin contrato esta temporada.', use: 'Ir al listado de clientes.' },
      { key: 'inicio.billed', title: 'Facturado de la temporada', what: 'Suma de todos los cargos emitidos este año (sin contar los anulados).', means: 'Incluye planes de pupilaje, extras y servicios puntuales.', use: 'Saber cuánto se ha facturado en total.' },
      { key: 'inicio.collected', title: 'Cobrado de la temporada', what: 'Suma de todos los pagos registrados este año.', means: 'La diferencia con lo facturado es lo que falta por cobrar.', use: 'Controlar la tesorería.' },
      { key: 'inicio.debt', title: 'Deuda vencida', what: 'Importe de los cargos cuyo vencimiento ya ha pasado y no están pagados del todo. Debajo, número de morosos.', means: 'Según contrato, quien tiene deuda vencida no puede solicitar botadura.', use: 'Ir a Morosos y reclamar.' },
      { key: 'inicio.contracts', title: 'Contratos sin firmar', what: 'Contratos de la temporada en borrador o enviados pero no firmados. Debajo, firmados que aún no tienen cargo.', means: 'Un contrato firmado sin facturar es dinero que se puede estar olvidando.', use: 'Ir a Contratos y completar firma o facturación.' },
      { key: 'inicio.activity', title: 'Actividad reciente del equipo', what: 'Las últimas 12 acciones: altas, cobros, botaduras, solicitudes web…', means: 'Indica quién hizo cada cosa y cuándo. «Sistema» son acciones automáticas o del formulario público.', use: 'Saber qué ha hecho el resto del equipo durante tu ausencia.' },
    ],
  },
  {
    id: 'botaduras',
    title: 'Agenda de botaduras',
    icon: '⚓',
    route: '/botaduras',
    shot: { file: 'botaduras.jpg' },
    intro: [
      'Es la cola de clientes que quieren usar su embarcación, por días. Se atiende por estricto orden de petición: el número de la izquierda es la posición según la hora en la que se pidió, no la hora a la que quieren salir.',
      'Una solicitud pasa por estos estados: Pendiente → Confirmada (se ha avisado al cliente) → En el agua (botada) → Finalizada (retirada del agua). También puede quedar como No presentado o Anulada.',
    ],
    items: [
      { key: 'botaduras.link', title: 'Enlace para clientes', what: 'Copia la dirección del formulario público /solicitar-botadura.', means: 'Es el mismo formulario que hay en la pantalla de acceso.', use: 'Pégalo en WhatsApp, en la web de la marina o en un código QR en la rampa.' },
      { key: 'botaduras.web', title: 'Solicitudes web por validar', what: 'Peticiones llegadas del formulario público.', means: 'La app propone el cliente que coincide por teléfono, matrícula, plaza o nombre. «No coincide» quiere decir que no se ha encontrado a nadie.', use: 'Pulsa la sugerencia correcta (o «Elegir cliente…») para pasarla a la cola conservando su hora de petición, o «Rechazar» si no procede.' },
      { key: 'botaduras.days', title: 'Selector de día', what: 'Botones Hoy y Mañana, flechas para el día anterior/siguiente, calendario y accesos rápidos a los próximos días con solicitudes.', means: 'El número tras la fecha es cuántas solicitudes hay ese día.', use: 'Preparar la jornada de mañana o revisar un día pasado.' },
      { key: 'botaduras.queue', title: 'En cola', what: 'Solicitudes pendientes y confirmadas del día, en orden de petición.', means: 'Etiqueta naranja «Pendiente»: aún no se ha avisado al cliente. Azul «Confirmada»: avisado. El aviso rojo indica deuda vencida.', use: 'Botones: «Confirmar aviso», «⚓ Botar» (la moto pasa al agua), «No se presentó» (puede cobrar la penalización) y «Anular».' },
      { key: 'botaduras.who', title: 'Quién viene', what: 'Si navega el titular o una persona autorizada.', means: 'Si el autorizado no está en regla aparece su estado (sin firmar, caducada…).', use: 'Comprobar el DNI de quien se presenta en la rampa.' },
      { key: 'botaduras.water', title: 'En el agua', what: 'Embarcaciones botadas que todavía no se han retirado.', means: 'Muestra la hora en que se botó cada una.', use: 'Pulsa «Retirada del agua» cuando vuelva. Útil al cierre para saber si falta alguna moto.' },
      { key: 'botaduras.done', title: 'Finalizadas / anuladas', what: 'Historial del día.', means: 'Atenuadas para no distraer.', use: '«Reabrir» si se marcó algo por error.' },
      { key: 'botaduras.new', title: 'Nueva solicitud', what: 'Formulario para apuntar una petición que llega por teléfono, WhatsApp, email o en persona.', means: 'Avisa si el titular tiene deuda o si el autorizado tiene problemas de autorización o documentación.', use: 'Apuntar la petición en el momento en que llega para respetar el orden.' },
    ],
    steps: [
      { title: 'Cómo apuntar una botadura que llega por teléfono', list: ['Pulsa «+ Nueva solicitud».', 'Busca al cliente por nombre, DNI, teléfono o matrícula.', 'Elige día, hora aproximada y canal (Teléfono).', 'En «Quién viene a navegar» elige el titular o una persona autorizada.', 'Pulsa «Añadir a la cola». Si sale un aviso amarillo, léelo: deuda, autorización o documentos.'] },
      { title: 'Cómo validar una solicitud web', list: ['En la caja «Solicitudes web por validar», comprueba nombre y teléfono (puedes llamar con 📞).', 'Pulsa la sugerencia correcta o «Elegir cliente…» y busca al titular.', 'Entra en la cola en su turno. Si no procede, pulsa «Rechazar» y anota el motivo.'] },
    ],
    tips: ['Según contrato, solo el titular al corriente de pago (o alguien autorizado por él) puede pedir botadura.', 'La penalización por no presentarse se configura en Ajustes › Tarifas (código NOSHOW).'],
  },
  {
    id: 'mar',
    title: 'Estado del mar',
    icon: '🌊',
    route: '/mar',
    shot: { file: 'mar.jpg' },
    intro: [
      'Previsión de viento, rachas, olas, periodo, lluvia y temperatura del agua para tu ubicación GPS o para cualquier otra zona. Los datos son de Open-Meteo.',
      'El indicador «apto / precaución / no recomendable» usa los umbrales de Ajustes. Para cada día se toma la peor hora entre las 10 y las 19 h.',
    ],
    items: [
      { key: 'mar.location', title: 'Barra de ubicación', what: 'Muestra la zona consultada: 📍 GPS del dispositivo, ⚓ coordenadas de la marina o 🧭 otra zona elegida.', means: 'Si el navegador no tiene permiso de ubicación se usa la marina.', use: '«Volver a mi ubicación», «Marina», buscar otra zona por nombre y guardarla en favoritas con ★.' },
      { key: 'mar.now', title: 'Ahora', what: 'Estado actual: viento medio, rachas, dirección, altura de ola, temperatura del agua.', means: 'El color resume si es apto para navegar en moto de agua según tus umbrales.', use: 'Decidir si se sigue botando o se avisa a los clientes en el agua.' },
      { key: 'mar.windNow', title: 'Viento', what: 'Viento medio en nudos, dirección de la que viene y fuerza en la escala Beaufort.', means: '1 nudo = 1,85 km/h. A partir de unos 12 nudos (fuerza 4) el mar se pica para una moto de agua.', use: 'Avisar a los clientes menos experimentados.' },
      { key: 'mar.gustNow', title: 'Rachas', what: 'Golpes de viento máximos previstos, en nudos y km/h.', means: 'Pueden ser bastante más fuertes que el viento medio.', use: 'Valorar el riesgo real en el agua.' },
      { key: 'mar.waveNow', title: 'Olas', what: 'Altura de ola, dirección de la que llega y periodo (segundos entre olas).', means: 'Periodo corto con ola alta = mar incómodo y peligroso para motos.', use: 'Decidir si se bota o se aplaza.' },
      { key: 'mar.sst', title: 'Temperatura del agua', what: 'Temperatura de la superficie del mar y del aire.', means: 'Con agua fría conviene neopreno aunque haga sol.', use: 'Recomendar equipación a los clientes.' },
      { key: 'mar.wind', title: 'Gráfica de viento y rachas', what: 'Viento medio y rachas de las próximas 24 horas, en nudos.', means: 'Las rachas son golpes de viento más fuertes que el medio: son las que tumban una moto parada.', use: 'Ver a qué hora empeora o mejora.' },
      { key: 'mar.waves', title: 'Gráfica de olas', what: 'Altura de ola prevista para las próximas 24 horas, en metros.', means: 'Altura significativa: media del tercio de olas más altas.', use: 'Planificar las botaduras en las horas de mar más tranquila.' },
      { key: 'mar.hourly', title: 'Hora a hora', what: 'Tabla con viento, rachas, olas, lluvia y estado para cada hora.', means: 'La flecha indica hacia dónde sopla el viento.', use: 'Responder a un cliente que pregunta «¿a qué hora estará mejor?».' },
      { key: 'mar.week', title: 'Próximos 7 días', what: 'Resumen diario de 10 a 19 h.', means: 'Se toma la peor hora del día para el semáforo.', use: 'Avisar con tiempo de un temporal a los que tienen botadura reservada.' },
    ],
    tips: ['El servicio gratuito de Open-Meteo es solo para uso no comercial. Para la versión comercial pon la clave de pago en Ajustes.'],
  },
  {
    id: 'clientes',
    title: 'Clientes',
    icon: '👤',
    route: '/clientes',
    shot: { file: 'clientes.jpg' },
    intro: ['Listado de todos los clientes con su embarcación, plaza y saldo. Al pulsar uno se abre su ficha completa.'],
    items: [
      { key: 'clientes.search', title: 'Buscador', what: 'Busca por nombre, DNI, teléfono, email, matrícula, número de bastidor (HIN) o plaza.', means: 'Filtra mientras escribes.', use: 'Encontrar a un cliente en segundos cuando llama.' },
      { key: 'clientes.quick', title: 'Alta rápida', what: 'Formulario único para dar de alta cliente, embarcación, plaza y contrato a la vez.', means: 'Al terminar puedes descargar el contrato en PDF para firmar.', use: 'Dar de alta a un cliente nuevo en el mostrador en un par de minutos.' },
      { key: 'clientes.pending', title: 'Columna Pendiente', what: 'Total que el cliente tiene por pagar, venza cuando venza.', means: 'Incluye cargos aún no vencidos.', use: 'Saber el saldo total del cliente.' },
      { key: 'clientes.overdue', title: 'Columna Vencido', what: 'Parte de lo pendiente cuya fecha de vencimiento ya ha pasado.', means: 'En rojo: el cliente es moroso y no puede pedir botadura.', use: 'Reclamar antes de aceptar una botadura.' },
      { key: 'clientes.csv', title: 'Exportar CSV', what: 'Descarga el listado en un fichero que abre Excel.', means: 'Incluye datos de contacto y saldos.', use: 'Enviar una circular o pasar datos a la gestoría.' },
    ],
    steps: [{ title: 'Cómo dar de alta un cliente nuevo', list: ['Pulsa «+ Alta rápida».', 'Rellena los datos del cliente (nombre obligatorio; DNI, teléfono y email recomendados).', 'Rellena la embarcación: marca, modelo, matrícula, HIN.', 'Elige plaza libre y plan de pupilaje; añade extras (taquilla, lavado…).', 'Guarda. Descarga el PDF del contrato, fírmalo y márcalo como firmado.'] }],
  },
  {
    id: 'ficha',
    title: 'Ficha de cliente',
    icon: '🗂',
    route: '/clientes/:id',
    shot: { file: 'ficha.jpg' },
    intro: ['Todo lo de un cliente en una sola pantalla, organizado en pestañas. Arriba están los botones para llamarle o escribirle por WhatsApp y los avisos importantes (deuda, infracciones).'],
    items: [
      { key: 'ficha.pending', title: 'Pendiente de cobro', what: 'Lo que debe el cliente en total.', means: 'En rojo si hay algo pendiente.', use: 'Cobrar desde la pestaña «Cargos y pagos».' },
      { key: 'ficha.boats', title: 'Embarcaciones', what: 'Número de embarcaciones activas del cliente.', means: 'Un cliente puede tener varias motos en varias plazas.', use: 'Ver y editar en la pestaña «Embarcaciones».' },
      { key: 'ficha.launches', title: 'Botaduras (últimas 30)', what: 'Botaduras finalizadas entre las últimas 30 solicitudes.', means: 'Mide cuánto usa el cliente su embarcación.', use: 'Detectar clientes que apenas navegan o que usan mucho el servicio.' },
      { key: 'ficha.incidents', title: 'Incidencias', what: 'Número de incidencias registradas para este cliente.', means: 'Incluye infracciones: tres leves en la temporada permiten la expulsión según contrato.', use: 'Ver el historial antes de renovar.' },
      { key: 'ficha.tabs', title: 'Pestañas de la ficha', what: 'Datos y documentos · Embarcaciones · Autorizados · Contratos · Cargos y pagos · Incidencias · Botaduras.', means: 'Cada pestaña permite añadir y editar lo suyo.', use: 'Subir el DNI, autorizar a un familiar, generar el contrato, cobrar…' },
    ],
  },
  {
    id: 'autorizados',
    title: 'Autorizaciones a terceros',
    icon: '🪪',
    route: '/autorizados',
    shot: { file: 'autorizados.jpg' },
    intro: [
      'Personas a las que el titular autoriza a pedir la botadura y usar su embarcación. El contrato incluye dos usuarios; los adicionales generan el cargo «Usuario adicional».',
      'Una autorización puede ser para todas las embarcaciones del titular o para una concreta, con fechas de validez. Las altas nuevas se hacen desde la ficha del cliente, pestaña «Autorizados».',
    ],
    items: [
      { key: 'autorizados.filter', title: 'Filtros de estado', what: 'Vigentes, sin firmar, caducadas, sin documentos, revocadas.', means: 'Vigente = firmada y dentro de fechas. Sin firmar = falta la autorización firmada por el titular.', use: 'Hacer la ronda de autorizaciones a regularizar.' },
      { key: 'autorizados.state', title: 'Etiqueta de estado', what: 'Color y texto del estado de cada autorización.', means: 'Verde vigente, naranja pendiente de firma o futura, rojo caducada o revocada.', use: 'Saber si esa persona puede navegar hoy.' },
      { key: 'autorizados.docs', title: 'Documentos del autorizado', what: 'DNI, licencia de navegación y autorización firmada.', means: 'Si falta alguno o está caducado se indica aquí y en la cola de botaduras.', use: 'Pedir los papeles que faltan.' },
    ],
  },
  {
    id: 'documentacion',
    title: 'Documentación',
    icon: '📎',
    route: '/documentacion',
    shot: { file: 'documentacion.jpg' },
    intro: [
      'Control de los papeles obligatorios de cada embarcación y propietario: permiso de navegación y seguro de la embarcación; DNI y licencia de navegación del propietario.',
      'Los archivos (foto o PDF) se suben desde la ficha del cliente. En el móvil el botón «Hacer foto» abre directamente la cámara. Si un documento tiene fecha de caducidad, la app avisa antes de que caduque.',
    ],
    items: [
      { key: 'documentacion.ok', title: 'Con documentación completa', what: 'Embarcaciones con todos los documentos obligatorios en vigor.', means: 'Pulsa para ver el listado completo.', use: 'Comprobar que todo está en regla.' },
      { key: 'documentacion.bad', title: 'Falta o está caducada', what: 'Embarcaciones o propietarios a los que les falta algo o tienen algo caducado.', means: 'El contrato se marca como «documentación incompleta».', use: 'Lista de trabajo para reclamar papeles.' },
      { key: 'documentacion.soon', title: 'Caduca en 30 días', what: 'Documentos que vencen en el próximo mes.', means: 'Aún son válidos, pero conviene pedir la renovación.', use: 'Avisar al cliente antes de que caduque el seguro.' },
    ],
  },
  {
    id: 'plazas',
    title: 'Plazas y zonas',
    icon: '▦',
    route: '/plazas',
    shot: { file: 'plazas.jpg' },
    intro: [
      'Mapa de todas las plazas agrupadas por zona (por ejemplo: Marina seca descubierta, Indoor, Plataforma). Los nombres, colores y cantidad de plazas los define el administrador.',
      'Al pulsar una plaza ocupada se abre la ficha del cliente; al pulsar una libre (administrador) se puede editar.',
    ],
    items: [
      { key: 'plazas.filter', title: 'Filtros', what: 'Todas, Libres, Ocupadas, Propias/taller, Bloqueadas, con su número.', means: 'Propia = moto de la empresa. Taller = en reparación. Bloqueada = no se puede usar.', use: 'Encontrar rápido una plaza libre para un alta.' },
      { key: 'plazas.legend', title: 'Leyenda de colores', what: 'Explica el color de cada estado.', means: 'La marca naranja indica una plaza ocupada cuyo contrato aún no está firmado.', use: 'Leer el mapa de un vistazo.' },
      { key: 'plazas.zone', title: 'Zona', what: 'Grupo de plazas con nombre y color propios, y su ocupación (ocupadas/total).', means: 'Las tarifas pueden depender de la zona.', use: 'Ver qué zona está llena.' },
      { key: 'plazas.add', title: 'Añadir plazas / zona', what: 'Crea muchas plazas de golpe (prefijo + rango de números, p. ej. IN-01 a IN-10) o una zona nueva.', means: 'Solo para administradores.', use: 'Configurar la marina el primer día o al ampliar.' },
    ],
  },
  {
    id: 'contratos',
    title: 'Contratos',
    icon: '📄',
    route: '/contratos',
    shot: { file: 'contratos.jpg' },
    intro: [
      'Contratos de depósito por temporada. Cada contrato une cliente, embarcación y plaza con los servicios contratados (plan anual o de temporada, plataforma, taquilla, lavado, pack completo…).',
      'El PDF se genera con la plantilla de la marina: datos del depositario, del usuario y de la embarcación, dibujo de daños, servicios con precios, cláusulas, Anexo I de autorizados y Anexo II de domiciliación.',
    ],
    items: [
      { key: 'contratos.season', title: 'Temporada', what: 'Año de los contratos que se muestran.', means: 'Por defecto, la temporada actual de Ajustes.', use: 'Consultar contratos de años anteriores o preparar los del siguiente.' },
      { key: 'contratos.status', title: 'Estados', what: 'Borrador → Enviado → Firmado. «Firmados sin facturar» muestra los que no tienen cargo.', means: 'Solo un contrato firmado obliga a las partes.', use: 'Seguir la campaña de renovaciones.' },
      { key: 'contratos.total', title: 'Total y Cobrado', what: 'Importe de los servicios del contrato y lo que ya se ha cobrado de sus cargos.', means: 'Si cobrado < total, hay pagos pendientes.', use: 'Controlar el cobro de cada contrato.' },
      { key: 'contratos.pdf', title: 'PDF del contrato', what: 'Botón que descarga el contrato listo para firmar.', means: 'Usa los datos y cláusulas actuales de Ajustes.', use: 'Imprimir o enviar por email para firma.' },
    ],
    steps: [{ title: 'Cómo facturar un contrato firmado', list: ['Abre el contrato y márcalo como «Firmado».', 'Pulsa «Generar cargo»: se crea el cargo con el total de los servicios.', 'Cuando pague, regístralo en Cobros.'] }],
  },
  {
    id: 'cobros',
    title: 'Cargos y cobros',
    icon: '€',
    route: '/cobros',
    shot: { file: 'cobros.jpg' },
    intro: [
      'Un cargo es algo que el cliente debe (plan, extra, repostaje, rescate, penalización…). Un pago es dinero recibido, total o parcial, que se aplica a un cargo.',
      'Estados del cargo: Pendiente, Parcial (pagado en parte), Pagado y Anulado.',
    ],
    items: [
      { key: 'cobros.filter', title: 'Filtros', what: 'Pendientes, Pagados, Anulados, Todos.', means: '«Pendientes» incluye los parciales.', use: 'Ver qué hay que cobrar.' },
      { key: 'cobros.summary', title: 'Resumen', what: 'Número de cargos visibles, importe total y cuánto queda pendiente.', means: 'Se recalcula con el filtro y la búsqueda.', use: 'Saber cuánto falta por cobrar de un cliente o concepto.' },
      { key: 'cobros.new', title: 'Cargo / servicio extra', what: 'Crea un cargo puntual: lavado, repostaje, rescate, usuario adicional…', means: 'Los precios salen de Ajustes › Tarifas.', use: 'Cobrar un servicio en el momento.' },
      { key: 'cobros.invoiced', title: 'Facturado / enviado', what: 'Marcas para saber si el cargo ya tiene factura y si se ha enviado al cliente.', means: 'Equivalen a las columnas FACTURADO y FAC. ENVIADA del Excel.', use: 'Coordinar con la gestoría.' },
      { key: 'cobros.pay', title: 'Cobrar', what: 'Registra un pago del cargo: importe, fecha, forma de pago y referencia.', means: 'Si se paga menos del total, queda «Parcial».', use: 'Apuntar cada cobro en el momento en que se recibe.' },
    ],
  },
  {
    id: 'morosos',
    title: 'Morosos',
    icon: '⚠',
    route: '/morosos',
    shot: { file: 'morosos.jpg' },
    intro: ['Clientes con cargos vencidos y no pagados, de mayor a menor deuda. Según el contrato (cláusula 10), una deuda vencida de más de 30 días, tras requerimiento fehaciente, es incumplimiento grave.'],
    items: [
      { key: 'morosos.total', title: 'Deuda vencida', what: 'Suma de toda la deuda vencida.', means: 'Solo cuenta cargos cuyo vencimiento ya ha pasado.', use: 'Seguir la evolución de la morosidad.' },
      { key: 'morosos.count', title: 'Clientes con deuda', what: 'Número de clientes morosos.', means: 'Ninguno de ellos puede pedir botadura según contrato.', use: 'Priorizar llamadas.' },
      { key: 'morosos.serious', title: 'Incumplimiento grave', what: 'Clientes cuya deuda más antigua supera los días configurados en Ajustes (30 por defecto).', means: 'Permite iniciar el procedimiento del contrato (requerimiento, rescisión).', use: 'Decidir medidas con la dirección.' },
      { key: 'morosos.grace', title: 'Días de margen', what: 'Muestra solo deudas con más de 0, 15, 30, 60 o 90 días de retraso.', means: 'Útil para no molestar por retrasos de pocos días.', use: 'Preparar la lista de reclamaciones.' },
    ],
  },
  {
    id: 'incidencias',
    title: 'Incidencias y accidentes',
    icon: '✚',
    route: '/incidencias',
    shot: { file: 'incidencias.jpg' },
    intro: ['Registro de accidentes, daños, averías e infracciones (leves y graves). Cada incidencia puede ir asociada a un cliente y una embarcación, con coste estimado y estado.'],
    items: [
      { key: 'incidencias.filter', title: 'Filtros', what: 'Por estado (abiertas, en curso, cerradas) y por tipo.', means: 'Abierta = sin atender. En curso = se está gestionando.', use: 'Ver qué falta por resolver.' },
      { key: 'incidencias.types', title: 'Tipos', what: 'Accidente, daño, infracción leve, infracción grave, avería, otro.', means: 'Tres infracciones leves en una temporada permiten la expulsión (cláusula 7).', use: 'Tener constancia por escrito ante el seguro o una reclamación.' },
    ],
  },
  {
    id: 'estadisticas',
    title: 'Estadísticas',
    icon: '📊',
    route: '/estadisticas',
    shot: { file: 'estadisticas.jpg' },
    intro: ['Gráficas de facturación, uso y ocupación de la temporada elegida. Pasa el ratón por las barras para ver el valor exacto.'],
    items: [
      { key: 'stats.billed', title: 'Facturado', what: 'Total facturado en la temporada.', means: 'Sin cargos anulados.', use: 'Comparar con temporadas anteriores.' },
      { key: 'stats.collected', title: 'Cobrado', what: 'Total cobrado y porcentaje sobre lo facturado.', means: 'Un porcentaje bajo indica problemas de cobro.', use: 'Medir la eficacia del cobro.' },
      { key: 'stats.occupancy', title: 'Ocupación', what: 'Porcentaje de plazas ocupadas.', means: 'Cuenta como ocupadas las que tienen embarcación, propias o en taller.', use: 'Decidir si ampliar o hacer promociones.' },
      { key: 'stats.launches', title: 'Botaduras realizadas', what: 'Botaduras completadas en la temporada y número de no presentados.', means: 'Muchos no presentados = conviene aplicar la penalización.', use: 'Dimensionar el personal de rampa.' },
      { key: 'stats.monthly', title: 'Facturación y cobros por mes', what: 'Barras de facturado y cobrado cada mes.', means: 'Picos en enero (renovaciones anuales) y mayo (temporada).', use: 'Prever la tesorería.' },
      { key: 'stats.launchesMonth', title: 'Botaduras por mes', what: 'Número de botaduras completadas cada mes.', means: 'Refleja la estacionalidad.', use: 'Planificar vacaciones y refuerzos.' },
      { key: 'stats.products', title: 'Ingresos por plan y servicio', what: 'Cuánto aporta cada plan y servicio contratado.', means: 'Ordenado de mayor a menor.', use: 'Saber qué se vende más y revisar precios.' },
      { key: 'stats.extras', title: 'Servicios extra puntuales', what: 'Cargos sueltos fuera de contrato: repostajes, rescates, lavados…', means: 'Ingresos adicionales al pupilaje.', use: 'Detectar servicios a potenciar.' },
      { key: 'stats.zones', title: 'Ocupación por zona', what: 'Plazas ocupadas sobre el total en cada zona.', means: 'Una zona al 100 % no admite más altas.', use: 'Repartir las nuevas altas.' },
      { key: 'stats.weekday', title: 'Días con más botaduras', what: 'Botaduras por día de la semana.', means: 'Normalmente sábados y domingos.', use: 'Organizar turnos.' },
      { key: 'stats.top', title: 'Clientes que más usan su embarcación', what: 'Ranking de clientes por número de botaduras.', means: 'Son los que más usan la grúa.', use: 'Fidelizar u ofrecer el pack completo.' },
      { key: 'stats.incidents', title: 'Incidencias', what: 'Incidencias de la temporada por tipo.', means: 'Ayuda a ver si hay un problema recurrente.', use: 'Mejorar la seguridad y las normas.' },
    ],
  },
  {
    id: 'ajustes',
    title: 'Ajustes',
    icon: '⚙',
    route: '/ajustes',
    shot: { file: 'ajustes.jpg' },
    intro: ['Configuración de la empresa, tarifas, texto del contrato y usuarios. Casi todo es solo para administradores; cada usuario puede cambiar su propia contraseña en «Mi cuenta».'],
    items: [
      { key: 'ajustes.company', title: 'Datos del depositario', what: 'Razón social, CIF, direcciones, email, lugar de firma y logo.', means: 'Aparecen en el contrato PDF.', use: 'Ponerlos una vez al empezar.' },
      { key: 'ajustes.season', title: 'Temporada actual', what: 'Año que usan por defecto Inicio, Contratos y Estadísticas.', means: 'Cámbiala al empezar la nueva temporada.', use: 'Pasar de una campaña a la siguiente.' },
      { key: 'ajustes.included', title: 'Usuarios autorizados incluidos', what: 'Cuántas personas autorizadas incluye el contrato sin coste (2).', means: 'A partir de ahí se cobra «Usuario adicional».', use: 'Ajustar si cambian las condiciones.' },
      { key: 'ajustes.overdue', title: 'Días de deuda para incumplimiento grave', what: 'Días de retraso a partir de los cuales una deuda es grave.', means: 'Lo usa la pantalla Morosos.', use: 'Alinear la app con el contrato.' },
      { key: 'ajustes.notice', title: 'Antelación mínima para botadura', what: 'Horas de antelación con que hay que pedir la botadura.', means: 'La portada no deja elegir horas más cercanas.', use: 'Aplicar la norma del contrato.' },
      { key: 'ajustes.schedule', title: 'Horario de botaduras por temporadas', what: 'Fases con sus fechas (pueden tener varios tramos), hora de apertura y cierre y días de la semana. También la antelación mínima y el plazo de confirmación.', means: 'La portada resalta la fase vigente y solo ofrece franjas dentro de su horario. Si dos fases coinciden, manda la primera. Lo puede cambiar todo el personal.', use: 'Adaptar la web al calendario real de la marina.' },
      { key: 'ajustes.public', title: 'Datos de la portada', what: 'Nombre, ubicación, enlace al mapa, teléfono, email y texto del aviso de privacidad que ven los clientes.', means: 'Solo lo cambian los administradores.', use: 'Que la portada muestre los datos reales del negocio.' },
      { key: 'ajustes.thresholds', title: 'Umbrales del estado del mar', what: 'Viento, rachas y olas a partir de los cuales se marca precaución o no recomendable.', means: 'Afectan a los semáforos de Inicio, Botaduras y Estado del mar.', use: 'Adaptarlos al tipo de embarcación y a la experiencia de los clientes.' },
      { key: 'ajustes.coords', title: 'Coordenadas de la marina', what: 'Latitud y longitud que se usan si el móvil no da su GPS.', means: 'Por defecto, Port de Sitges-Aiguadolç.', use: 'Que la previsión sea de la marina.' },
      { key: 'ajustes.apikey', title: 'Clave API comercial', what: 'Clave de pago de Open-Meteo.', means: 'Necesaria para uso comercial de los datos meteorológicos.', use: 'Cumplir la licencia al vender el servicio.' },
      { key: 'ajustes.products', title: 'Tarifas y servicios', what: 'Planes, extras y servicios puntuales con su precio.', means: 'Lo que se elige en contratos y cargos.', use: 'Actualizar precios cada temporada.' },
      { key: 'ajustes.clauses', title: 'Texto del contrato', what: 'Horarios y cláusulas que se imprimen en el PDF.', means: 'Admite marcas como {{EMPRESA}} o {{CIF}} que se sustituyen solas.', use: 'Adaptar el contrato con el asesor legal.' },
      { key: 'ajustes.users', title: 'Usuarios', what: 'Alta, baja y rol de las personas del equipo.', means: 'Al desactivar a alguien se le cierra la sesión.', use: 'Gestionar quién entra en la app.' },
      { key: 'ajustes.resets', title: 'Recuperación de contraseñas', what: 'Avisos de quien ha pulsado «¿Has olvidado tu contraseña?» y botón «Crear enlace» en cada usuario.', means: 'El enlace vale 24 horas y solo sirve una vez. Si hay correo configurado (SMTP_URL), el enlace le llega solo por email.', use: 'Pasarle el enlace por WhatsApp para que elija su contraseña nueva.' },
    ],
  },
];

// Índice plano de los iconos «i»: clave → texto
export const HELP_TIPS = Object.fromEntries(
  HELP_SECTIONS.flatMap((s) => s.items.map((it, i) => [it.key, { ...it, n: i + 1, section: s.id, sectionTitle: s.title }]))
);

// ---- Idiomas: la versión inglesa vive en help.en.js con la misma estructura y claves ----
import { HELP_SECTIONS_EN, HELP_TITLE_EN, HELP_SUBTITLE_EN } from './help.en.js';
const tipsOf = (sections) => Object.fromEntries(sections.flatMap((s) => s.items.map((it, i) => [it.key, { ...it, n: i + 1, section: s.id, sectionTitle: s.title }])));
const BY_LANG = {
  es: { title: HELP_TITLE, subtitle: HELP_SUBTITLE, sections: HELP_SECTIONS, tips: HELP_TIPS },
  en: { title: HELP_TITLE_EN, subtitle: HELP_SUBTITLE_EN, sections: HELP_SECTIONS_EN, tips: tipsOf(HELP_SECTIONS_EN) },
};
export const helpFor = (lang) => BY_LANG[lang] || BY_LANG.es;
