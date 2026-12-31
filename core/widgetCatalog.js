/**
 * Catalogo de tipos de widget: nombre visible, tamano por defecto,
 * configuracion inicial y campos editables desde preferencias. Lo comparten
 * la shell y las preferencias.
 *
 * Modulo puro: la clase que dibuja cada tipo se registra aparte, en
 * `widgets/index.js`, porque depende de St y no puede cargarse en prefs.
 */

/**
 * @typedef {object} ConfigField
 * @property {string} key - Clave dentro de `entry.config`.
 * @property {string} label
 * @property {'text' | 'number' | 'boolean' | 'choice'} type
 * @property {string} [hint] - Texto de ayuda.
 * @property {number} [min]
 * @property {number} [max]
 * @property {number} [step]
 * @property {Array<[string, string]>} [choices] - Pares [valor, etiqueta].
 */

/**
 * @typedef {object} WidgetVariant
 * @property {string} id - Identificador estable que se guarda en `entry.variant`.
 * @property {string} name - Nombre visible.
 */

/**
 * @typedef {object} WidgetType
 * @property {string} type - Identificador estable que se guarda en la disposicion.
 * @property {string} name - Nombre visible.
 * @property {ReadonlyArray<WidgetVariant>} variants - Modelos de presentacion; el primero es el de por defecto.
 * @property {{w: number, h: number}} defaultSize - Tamano inicial en celdas.
 * @property {{w: number, h: number}} minSize - Tamano minimo en celdas.
 * @property {object} defaultConfig - Configuracion inicial del widget.
 * @property {Array<ConfigField>} configFields
 */

const APP_FIELD = Object.freeze({
    key: 'appId',
    label: 'Aplicacion al pulsar',
    type: 'text',
    hint: 'Id .desktop, por ejemplo org.gnome.Calendar.desktop (vacio = automatico)',
});

const CITY_FIELD = Object.freeze({key: 'city', label: 'Ciudad', type: 'text', hint: 'Por ejemplo Madrid o Buenos Aires'});

/**
 * Estilos de tarjeta que puede elegir cada widget, como pares [valor, etiqueta].
 * El primero es el de por defecto.
 */
export const CARD_STYLES = Object.freeze([
    ['card', 'Tarjeta'],
    ['transparent', 'Transparente'],
    ['outline', 'Contorno'],
]);

const cardStyleIds = new Set(CARD_STYLES.map(([value]) => value));

/**
 * @param {Array<[string, string]>} pairs - Pares [id, nombre].
 * @returns {ReadonlyArray<WidgetVariant>}
 */
function variantList(pairs) {
    return Object.freeze(pairs.map(([id, name]) => Object.freeze({id, name})));
}

/** @type {ReadonlyArray<WidgetType>} */
export const WIDGET_TYPES = Object.freeze([
    {
        type: 'clock',
        variants: variantList([['digital', 'Digital'], ['analog', 'Analogico'], ['minimal', 'Minimalista'], ['stacked', 'Vertical'], ['binary', 'Binario'], ['words', 'En palabras']]),
        name: 'Reloj',
        defaultSize: {w: 4, h: 2},
        minSize: {w: 2, h: 1},
        defaultConfig: {showSeconds: false, showDate: true, appId: ''},
        configFields: [
            {key: 'showSeconds', label: 'Mostrar segundos', type: 'boolean'},
            {key: 'showDate', label: 'Mostrar fecha', type: 'boolean'},
            APP_FIELD,
        ],
    },
    {
        type: 'calendar',
        variants: variantList([['month', 'Mes'], ['day', 'Dia destacado'], ['week', 'Semana'], ['year', 'Progreso del ano'], ['strip', 'Proximos dias'], ['agenda', 'Agenda']]),
        name: 'Calendario',
        defaultSize: {w: 4, h: 4},
        minSize: {w: 3, h: 3},
        defaultConfig: {appId: ''},
        configFields: [APP_FIELD],
    },
    {
        type: 'notes',
        variants: variantList([['note', 'Nota'], ['list', 'Lista'], ['highlight', 'Destacada'], ['sticky', 'Posit'], ['titled', 'Con titular']]),
        name: 'Notas rapidas',
        defaultSize: {w: 3, h: 3},
        minSize: {w: 2, h: 2},
        defaultConfig: {text: ''},
        configFields: [],
    },
    {
        type: 'system',
        variants: variantList([['bars', 'Barras'], ['rings', 'Anillos'], ['compact', 'Compacto'], ['graph', 'Grafica'], ['gauges', 'Medidores'], ['stackedRings', 'Anillos vertical']]),
        name: 'Monitor del sistema',
        defaultSize: {w: 4, h: 3},
        minSize: {w: 3, h: 2},
        defaultConfig: {
            intervalSeconds: 2, diskPath: '/', showTemperature: false, showNetwork: false, showGpu: false, appId: '',
        },
        configFields: [
            {key: 'intervalSeconds', label: 'Intervalo de refresco (s)', type: 'number', min: 1, max: 60, step: 1},
            {key: 'diskPath', label: 'Ruta del disco', type: 'text'},
            {key: 'showTemperature', label: 'Mostrar temperatura de la CPU', type: 'boolean'},
            {key: 'showNetwork', label: 'Mostrar red', type: 'boolean'},
            {key: 'showGpu', label: 'Mostrar GPU (solo AMD)', type: 'boolean'},
            APP_FIELD,
        ],
    },
    {
        type: 'media',
        variants: variantList([['full', 'Completo'], ['compact', 'Compacto'], ['cover', 'Caratula'], ['controls', 'Solo controles'], ['text', 'Solo texto']]),
        name: 'Multimedia',
        defaultSize: {w: 6, h: 3},
        minSize: {w: 4, h: 2},
        defaultConfig: {preferredPlayers: '', showProgress: true},
        configFields: [
            {key: 'preferredPlayers', label: 'Reproductores preferidos', type: 'text',
                hint: 'Separados por comas, por ejemplo spotify, firefox'},
            {key: 'showProgress', label: 'Mostrar progreso', type: 'boolean'},
        ],
    },
    {
        type: 'weather',
        variants: variantList([['full', 'Completo'], ['compact', 'Compacto'], ['forecast', 'Prevision'], ['detailed', 'Detallado'], ['minimal', 'Minimalista']]),
        name: 'Tiempo',
        defaultSize: {w: 4, h: 3},
        minSize: {w: 2, h: 2},
        defaultConfig: {city: 'Madrid', units: 'celsius', hourlyCount: 6, appId: ''},
        configFields: [
            CITY_FIELD,
            {key: 'units', label: 'Unidades', type: 'choice', choices: [['celsius', 'Celsius'], ['fahrenheit', 'Fahrenheit']]},
            {key: 'hourlyCount', label: 'Horas de prevision', type: 'number', min: 0, max: 8, step: 1},
            APP_FIELD,
        ],
    },
    {
        type: 'solar',
        variants: variantList([['full', 'Completo'], ['arc', 'Arco solar'], ['compact', 'Compacto'], ['moon', 'Luna'], ['times', 'Horario']]),
        name: 'Sol y luna',
        defaultSize: {w: 4, h: 3},
        minSize: {w: 3, h: 2},
        defaultConfig: {city: 'Madrid', appId: ''},
        configFields: [CITY_FIELD, APP_FIELD],
    },
    {
        type: 'rss',
        variants: variantList([['list', 'Lista'], ['headlines', 'Solo titulares'], ['rotating', 'Una a una'], ['compact', 'Compacto'], ['featured', 'Destacada']]),
        name: 'Noticias (RSS)',
        defaultSize: {w: 5, h: 4},
        minSize: {w: 3, h: 2},
        defaultConfig: {title: 'Noticias', feeds: '', maxItems: 6, refreshMinutes: 30},
        configFields: [
            {key: 'title', label: 'Titulo', type: 'text'},
            {key: 'feeds', label: 'Feeds', type: 'text', hint: 'URLs de feeds RSS o Atom separadas por comas'},
            {key: 'maxItems', label: 'Noticias a mostrar', type: 'number', min: 1, max: 20, step: 1},
            {key: 'refreshMinutes', label: 'Refresco (min)', type: 'number', min: 5, max: 240, step: 5},
        ],
    },
    {
        type: 'github',
        variants: variantList([['full', 'Completo'], ['heatmap', 'Solo mapa'], ['stats', 'Solo cifras'], ['streak', 'Racha'], ['week', 'Ultima semana']]),
        name: 'Contribuciones GitHub',
        defaultSize: {w: 6, h: 3},
        minSize: {w: 4, h: 2},
        defaultConfig: {username: '', weeks: 26},
        configFields: [
            {key: 'username', label: 'Usuario de GitHub', type: 'text'},
            {key: 'weeks', label: 'Semanas a mostrar', type: 'number', min: 4, max: 53, step: 1},
        ],
    },
    {
        type: 'pomodoro',
        variants: variantList([['full', 'Completo'], ['ring', 'Anillo'], ['minimal', 'Minimalista'], ['bar', 'Barra'], ['sessions', 'Sesiones']]),
        name: 'Pomodoro',
        defaultSize: {w: 3, h: 3},
        minSize: {w: 2, h: 2},
        defaultConfig: {workMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, sessionsBeforeLongBreak: 4},
        configFields: [
            {key: 'workMinutes', label: 'Trabajo (min)', type: 'number', min: 1, max: 120, step: 1},
            {key: 'shortBreakMinutes', label: 'Descanso corto (min)', type: 'number', min: 1, max: 60, step: 1},
            {key: 'longBreakMinutes', label: 'Descanso largo (min)', type: 'number', min: 1, max: 120, step: 1},
            {key: 'sessionsBeforeLongBreak', label: 'Sesiones hasta el descanso largo', type: 'number', min: 1, max: 12, step: 1},
        ],
    },
    {
        type: 'worldClock',
        variants: variantList([['list', 'Lista'], ['columns', 'Columnas'], ['analog', 'Analogicos'], ['primary', 'Principal'], ['daynight', 'Dia y noche']]),
        name: 'Reloj mundial',
        defaultSize: {w: 4, h: 3},
        minSize: {w: 3, h: 2},
        defaultConfig: {zones: 'Europe/London, America/New_York, Asia/Tokyo', appId: ''},
        configFields: [
            {key: 'zones', label: 'Zonas horarias', type: 'text', hint: 'Identificadores IANA separados por comas (Europe/Madrid)'},
            APP_FIELD,
        ],
    },
    {
        type: 'tasks',
        variants: variantList([['list', 'Lista'], ['pending', 'Solo pendientes'], ['progress', 'Progreso'], ['next', 'Siguiente'], ['sticky', 'Posit']]),
        name: 'Tareas',
        defaultSize: {w: 4, h: 4},
        minSize: {w: 2, h: 2},
        defaultConfig: {title: 'Tareas', text: ''},
        configFields: [{key: 'title', label: 'Titulo', type: 'text'}],
    },
    {
        type: 'battery',
        variants: variantList([['list', 'Lista'], ['rings', 'Anillos'], ['compact', 'Compacto'], ['gauges', 'Medidores'], ['primary', 'Principal']]),
        name: 'Bateria y dispositivos',
        defaultSize: {w: 4, h: 3},
        minSize: {w: 2, h: 2},
        defaultConfig: {},
        configFields: [],
    },
    {
        type: 'countdown',
        variants: variantList([['days', 'Dias'], ['detailed', 'Detallado'], ['minimal', 'Minimalista'], ['weeks', 'Semanas'], ['banner', 'Destacada']]),
        name: 'Cuenta atras',
        defaultSize: {w: 4, h: 3},
        minSize: {w: 2, h: 1},
        defaultConfig: {title: '', target: ''},
        configFields: [
            {key: 'title', label: 'Titulo', type: 'text'},
            {key: 'target', label: 'Fecha (AAAA-MM-DD o AAAA-MM-DD HH:MM)', type: 'text', hint: 'Por ejemplo 2027-08-15 o 2027-08-15 18:30'},
        ],
    },
    {
        type: 'photos',
        variants: variantList([['cover', 'Rellenar'], ['contain', 'Completa'], ['polaroid', 'Polaroid'], ['caption', 'Con titulo'], ['framed', 'Con marco']]),
        name: 'Marco de fotos',
        defaultSize: {w: 5, h: 4},
        minSize: {w: 2, h: 2},
        defaultConfig: {folder: '', intervalSeconds: 60, shuffle: true},
        configFields: [
            {key: 'folder', label: 'Carpeta (vacio = Imagenes)', type: 'text', hint: 'Ruta completa, por ejemplo /home/usuario/Fotos'},
            {key: 'intervalSeconds', label: 'Cambiar cada (s)', type: 'number', min: 5, max: 86400, step: 5},
            {key: 'shuffle', label: 'Orden aleatorio', type: 'boolean'},
        ],
    },
    {
        type: 'command',
        variants: variantList([['text', 'Texto'], ['terminal', 'Terminal'], ['figure', 'Cifra grande'], ['centered', 'Centrado'], ['highlight', 'Destacada']]),
        name: 'Script propio',
        defaultSize: {w: 4, h: 3},
        minSize: {w: 2, h: 1},
        defaultConfig: {enabled: false, title: '', command: '', intervalSeconds: 60},
        configFields: [
            {key: 'enabled', label: 'Permitir que se ejecute', type: 'boolean'},
            {key: 'title', label: 'Titulo', type: 'text'},
            {key: 'command', label: 'Comando', type: 'text', hint: 'Se ejecuta con /bin/sh y tu usuario; maximo 15 segundos'},
            {key: 'intervalSeconds', label: 'Repetir cada (s)', type: 'number', min: 2, max: 86400, step: 5},
        ],
    },
].map(entry => Object.freeze(entry)));

const typesById = new Map(WIDGET_TYPES.map(entry => [entry.type, entry]));

/**
 * @param {string} type
 * @returns {WidgetType | undefined}
 */
export function getWidgetType(type) {
    return typesById.get(type);
}

/**
 * @param {string} type
 * @returns {boolean}
 */
export function isKnownWidgetType(type) {
    return typesById.has(type);
}

/**
 * Modelo valido para un tipo: el pedido si existe, si no el de por defecto.
 *
 * @param {string} type
 * @param {unknown} variant
 * @returns {string}
 * @throws {RangeError} Si el tipo no existe.
 */
export function resolveVariant(type, variant) {
    const widgetType = typesById.get(type);
    if (!widgetType)
        throw new RangeError(`Tipo de widget desconocido: ${type}`);
    const match = widgetType.variants.find(candidate => candidate.id === variant);
    return (match ?? widgetType.variants[0]).id;
}

/**
 * @param {unknown} cardStyle
 * @returns {string} El estilo pedido si existe; si no, el de por defecto.
 */
export function resolveCardStyle(cardStyle) {
    return cardStyleIds.has(cardStyle) ? cardStyle : CARD_STYLES[0][0];
}
