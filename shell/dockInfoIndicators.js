/**
 * Indicadores de las islas junto al dock.
 *
 * Patron Strategy: cada indicador sabe leer su dato y pintarlo, y el
 * controlador los trata igual (intervalo, update, destroy). La factoria
 * createIndicator() los crea a partir del id guardado en los ajustes.
 *
 * Los de rendimiento leen /proc y /sys, ficheros virtuales que el kernel
 * genera en memoria: la lectura sincrona no bloquea la shell. El disco si
 * se consulta de forma asincrona (ver shell/diskUsage.js).
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {
    batteryIconName, formatPercent, formatRate, formatTemperature, networkRate, parseBattery, parseNetDev,
} from '../core/dockInfoModel.js';
import {cpuUsage, parseCpuTimes, parseMeminfo} from '../core/systemParsers.js';
import {buildForecastUrl, parseForecast, weatherCodeInfo} from '../core/weatherModel.js';
import {DiskUsageReader} from './diskUsage.js';
import {isCancelledError} from './httpClient.js';
import {makeBox} from './compat.js';
import {resolveSystemPlace} from './systemLocation.js';

const ICON_SIZE = 16;
const POWER_SUPPLY_DIR = '/sys/class/power_supply';
const WEATHER_REFRESH_SECONDS = 30 * 60;
const WEATHER_CACHE_SECONDS = 10 * 60;
const decoder = new TextDecoder();

/**
 * @param {string} path
 * @returns {string}
 * @throws {GLib.Error} Si no se puede leer.
 */
function readTextFile(path) {
    const [, contents] = GLib.file_get_contents(path);
    return decoder.decode(contents);
}

/**
 * @typedef {object} IndicatorServices
 * @property {import('./httpClient.js').HttpClient} http
 * @property {import('./geocoder.js').Geocoder} geocoder
 * @property {string} city - Ciudad del tiempo; vacio = ubicacion del sistema.
 */

/** Base comun: un icono opcional, una etiqueta tenue y el valor. */
class DockIndicator {
    /**
     * @param {object} params
     * @param {string | null} params.iconName
     * @param {string} [params.caption] - Texto fijo antes del valor (por ejemplo `CPU`).
     * @param {number} params.intervalSeconds
     */
    constructor({iconName, caption = '', intervalSeconds}) {
        this.intervalSeconds = intervalSeconds;
        this.actor = makeBox(false, {style_class: 'wm-dock-info-item', y_align: Clutter.ActorAlign.CENTER});
        if (iconName) {
            this._icon = new St.Icon({icon_name: iconName, icon_size: ICON_SIZE, y_align: Clutter.ActorAlign.CENTER});
            this.actor.add_child(this._icon);
        }
        if (caption) {
            this.actor.add_child(new St.Label({text: caption, style_class: 'wm-dock-info-caption',
                y_align: Clutter.ActorAlign.CENTER}));
        }
        this._value = new St.Label({text: '--', style_class: 'wm-dock-info-value', y_align: Clutter.ActorAlign.CENTER});
        this.actor.add_child(this._value);
    }

    /** Lee el dato y lo pinta. Las subclases lo implementan. */
    update() {}

    /**
     * @param {string} text
     */
    setValue(text) {
        this._value.text = text;
    }

    /**
     * @param {string} iconName
     */
    setIcon(iconName) {
        if (this._icon)
            this._icon.icon_name = iconName;
    }

    /**
     * Pinta `--` y deja el motivo en el registro, sin repetirlo en cada ciclo.
     *
     * @param {Error} error
     */
    showError(error) {
        this.setValue('--');
        if (this._lastError !== error.message)
            console.warn(`[widget-manager] Indicador del dock: ${error.message}`);
        this._lastError = error.message;
    }

    destroy() {
        this.actor.destroy();
    }
}

class CpuIndicator extends DockIndicator {
    constructor() {
        super({iconName: null, caption: 'CPU', intervalSeconds: 2});
        this._previous = null;
    }

    update() {
        try {
            const current = parseCpuTimes(readTextFile('/proc/stat'));
            if (this._previous)
                this.setValue(formatPercent(cpuUsage(this._previous, current)));
            this._previous = current;
        } catch (error) {
            this.showError(error);
        }
    }
}

class MemoryIndicator extends DockIndicator {
    constructor() {
        super({iconName: null, caption: 'RAM', intervalSeconds: 5});
    }

    update() {
        try {
            this.setValue(formatPercent(parseMeminfo(readTextFile('/proc/meminfo')).usedFraction));
        } catch (error) {
            this.showError(error);
        }
    }
}

class DiskIndicator extends DockIndicator {
    constructor() {
        super({iconName: 'drive-harddisk-symbolic', intervalSeconds: 60});
        this._reader = new DiskUsageReader();
        this._cancellable = new Gio.Cancellable();
    }

    update() {
        this._reader.read('/', this._cancellable).then(usage => {
            if (usage && !this._cancellable.is_cancelled())
                this.setValue(formatPercent(usage.size > 0 ? (usage.size - usage.free) / usage.size : 0));
        }).catch(error => {
            if (!isCancelledError(error))
                this.showError(error);
        });
    }

    destroy() {
        this._cancellable.cancel();
        super.destroy();
    }
}

class NetworkIndicator extends DockIndicator {
    constructor() {
        super({iconName: 'network-transmit-receive-symbolic', intervalSeconds: 2});
        this._previous = null;
        this._previousTime = 0;
    }

    update() {
        try {
            const current = parseNetDev(readTextFile('/proc/net/dev'));
            const now = GLib.get_monotonic_time();
            if (this._previous) {
                const {down, up} = networkRate(this._previous, current, (now - this._previousTime) / 1e6);
                this.setValue(`↓ ${formatRate(down)}  ↑ ${formatRate(up)}`);
            }
            this._previous = current;
            this._previousTime = now;
        } catch (error) {
            this.showError(error);
        }
    }
}

class BatteryIndicator extends DockIndicator {
    constructor() {
        super({iconName: 'battery-missing-symbolic', intervalSeconds: 30});
        this._batteryDir = findBatteryDir();
        // Sin bateria (equipos de sobremesa) el indicador no ocupa sitio.
        this.actor.visible = this._batteryDir !== null;
    }

    update() {
        if (!this._batteryDir)
            return;
        try {
            const battery = parseBattery(
                readTextFile(GLib.build_filenamev([this._batteryDir, 'capacity'])),
                readTextFile(GLib.build_filenamev([this._batteryDir, 'status'])));
            if (!battery)
                throw new Error('Capacidad de la bateria no valida');
            this.setIcon(batteryIconName(battery));
            this.setValue(`${battery.percent} %`);
        } catch (error) {
            this.showError(error);
        }
    }
}

/**
 * @returns {string | null} Carpeta de la primera bateria del sistema.
 */
function findBatteryDir() {
    try {
        const enumerator = Gio.File.new_for_path(POWER_SUPPLY_DIR)
            .enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
        try {
            for (let info = enumerator.next_file(null); info; info = enumerator.next_file(null)) {
                const dir = GLib.build_filenamev([POWER_SUPPLY_DIR, info.get_name()]);
                if (readTextFile(GLib.build_filenamev([dir, 'type'])).trim() === 'Battery')
                    return dir;
            }
        } finally {
            enumerator.close(null);
        }
    } catch (error) {
        console.warn(`[widget-manager] No se pudo buscar la bateria: ${error.message}`);
    }
    return null;
}

class ClockIndicator extends DockIndicator {
    constructor() {
        super({iconName: null, intervalSeconds: 1});
    }

    update() {
        this.setValue(GLib.DateTime.new_now_local().format('%a %e %b  %H:%M') ?? '--');
    }
}

class WeatherIndicator extends DockIndicator {
    /**
     * @param {IndicatorServices} services
     */
    constructor(services) {
        super({iconName: 'weather-clear-symbolic', intervalSeconds: WEATHER_REFRESH_SECONDS});
        this._services = services;
        this._cancellable = new Gio.Cancellable();
        this._place = null;
    }

    update() {
        this._refresh().catch(error => {
            if (!isCancelledError(error))
                this.showError(error);
        });
    }

    async _refresh() {
        const {city, geocoder, http} = this._services;
        // La ubicacion no cambia mientras viva el indicador: si cambia la
        // ciudad en los ajustes, el controlador crea uno nuevo.
        this._place ??= city
            ? await geocoder.resolve(city, this._cancellable)
            : await resolveSystemPlace(geocoder, this._cancellable);
        const json = await http.getJson(buildForecastUrl(this._place, 'celsius'), {
            cancellable: this._cancellable,
            cacheSeconds: WEATHER_CACHE_SECONDS,
        });
        if (this._cancellable.is_cancelled())
            return;
        const {current} = parseForecast(json, 0);
        const info = weatherCodeInfo(current.code, current.isDay);
        this.setIcon(info.icon);
        this.setValue(`${formatTemperature(current.temperature)}  ${this._place.name}`.trim());
        this.actor.accessible_name = `${info.label}, ${formatTemperature(current.temperature)}`;
    }

    destroy() {
        this._cancellable.cancel();
        super.destroy();
    }
}

/** Factoria: id guardado en los ajustes -> clase del indicador. */
const INDICATOR_CLASSES = Object.freeze({
    weather: WeatherIndicator,
    cpu: CpuIndicator,
    memory: MemoryIndicator,
    disk: DiskIndicator,
    network: NetworkIndicator,
    battery: BatteryIndicator,
    clock: ClockIndicator,
});

/**
 * @param {string} id - Valor de DOCK_INFO_INDICATORS.
 * @param {IndicatorServices} services
 * @returns {DockIndicator}
 * @throws {RangeError} Si el id no existe.
 */
export function createIndicator(id, services) {
    const IndicatorClass = INDICATOR_CLASSES[id];
    if (!IndicatorClass)
        throw new RangeError(`Indicador desconocido: ${id}`);
    return new IndicatorClass(services);
}
