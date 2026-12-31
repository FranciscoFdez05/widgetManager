import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {buildContributionsUrl, computeStreaks, lastWeeks, parseContributions} from '../core/githubContributions.js';
import {choosePlayer, formatTrackTime, MPRIS_PREFIX, parseMetadata} from '../core/mediaModel.js';
import {createPomodoro, formatClock, PHASES, remainingMs, resetPhase, tick, toggle} from '../core/pomodoro.js';
import {decodeEntities, formatAge, mergeFeedItems, parseFeed, parseFeedList} from '../core/rssParser.js';
import {formatCountdown, moonPhase, nextSunEvent, sunTimes} from '../core/solar.js';
import {TtlCache} from '../core/ttlCache.js';
import {
    buildForecastPageUrl,
    buildForecastUrl,
    buildGeocodingUrl,
    parseForecast,
    parseGeocoding,
    weatherCodeInfo,
} from '../core/weatherModel.js';
import {dayOffsetLabel, parseZoneList, zoneLabel} from '../core/worldClock.js';

const minutesBetween = (a, b) => Math.abs(a - b) / 60000;

describe('TtlCache', () => {
    it('caduca las entradas y respeta el tamano maximo', () => {
        let now = 0;
        const cache = new TtlCache({maxEntries: 2, now: () => now});
        cache.set('a', 1, 100);
        cache.set('b', 2, 100);
        cache.set('c', 3, 100);
        assert.equal(cache.get('a'), undefined);
        assert.equal(cache.get('b'), 2);
        now = 100;
        assert.equal(cache.get('b'), undefined);
        assert.equal(cache.size, 1);
    });

    it('rechaza un tamano no positivo', () => {
        assert.throws(() => new TtlCache({maxEntries: 0}), RangeError);
    });
});

describe('tiempo', () => {
    it('traduce codigos WMO de dia y de noche', () => {
        assert.deepEqual(weatherCodeInfo(0, true), {icon: 'weather-clear-symbolic', label: 'Despejado'});
        assert.equal(weatherCodeInfo(0, false).icon, 'weather-clear-night-symbolic');
        assert.equal(weatherCodeInfo(95, true).label, 'Tormenta');
        assert.equal(weatherCodeInfo(1234, true).label, 'Desconocido');
    });

    it('construye las URL codificando la ciudad', () => {
        assert.match(buildGeocodingUrl(' Buenos Aires '), /name=Buenos\+Aires&count=1/);
        assert.throws(() => buildGeocodingUrl('  '), RangeError);
        assert.equal(new URL(buildGeocodingUrl('A&B = Ñ')).searchParams.get('name'), 'A&B = Ñ');
        const url = buildForecastUrl({latitude: 40.4, longitude: -3.7}, 'fahrenheit');
        assert.match(url, /latitude=40.4&longitude=-3.7/);
        assert.match(url, /temperature_unit=fahrenheit/);
    });

    it('construye la pagina de prevision redondeando las coordenadas', () => {
        assert.equal(buildForecastPageUrl({name: 'Madrid', latitude: 40.416775, longitude: -3.70379}),
            'https://www.yr.no/en/forecast/daily-table/40.4168,-3.7038');
        assert.equal(buildForecastPageUrl({name: 'Origen', latitude: 0, longitude: 0}),
            'https://www.yr.no/en/forecast/daily-table/0,0');
    });

    it('no construye la pagina de prevision sin coordenadas validas', () => {
        assert.equal(buildForecastPageUrl(null), null);
        assert.equal(buildForecastPageUrl(undefined), null);
        assert.equal(buildForecastPageUrl({name: 'X', latitude: NaN, longitude: 2}), null);
        assert.equal(buildForecastPageUrl({name: 'X', latitude: '40', longitude: 2}), null);
    });

    it('lee la geocodificacion o devuelve null', () => {
        assert.deepEqual(parseGeocoding({results: [{name: 'Madrid', latitude: 40.4, longitude: -3.7}]}),
            {name: 'Madrid', latitude: 40.4, longitude: -3.7});
        assert.equal(parseGeocoding({}), null);
    });

    it('devuelve las horas siguientes a la actual', () => {
        const json = {
            current: {time: '2026-12-07T10:15', temperature_2m: 12.4, weather_code: 2, is_day: 1},
            hourly: {
                time: ['2026-12-07T09:00', '2026-12-07T10:00', '2026-12-07T11:00', '2026-12-07T12:00'],
                temperature_2m: [10, 11, 13, 14],
                weather_code: [0, 1, 2, 3],
                is_day: [1, 1, 1, 1],
            },
            daily: {temperature_2m_max: [15], temperature_2m_min: [6]},
        };
        const forecast = parseForecast(json, 2);
        assert.deepEqual(forecast.hourly.map(hour => hour.time), ['11:00', '12:00']);
        assert.deepEqual(forecast.today, {max: 15, min: 6});
        assert.equal(forecast.current.isDay, true);
        assert.throws(() => parseForecast({}, 2), Error);
    });
});

describe('sol y luna', () => {
    it('calcula salida y puesta en Madrid en el solsticio de verano', () => {
        const {sunrise, sunset, kind} = sunTimes(new Date(Date.UTC(2026, 5, 21, 12)), 40.4168, -3.7038);
        assert.equal(kind, 'normal');
        // Referencia: 06:45 y 21:48 hora peninsular (UTC+2).
        assert.ok(minutesBetween(sunrise, Date.UTC(2026, 5, 21, 4, 45)) < 4);
        assert.ok(minutesBetween(sunset, Date.UTC(2026, 5, 21, 19, 48)) < 4);
    });

    it('detecta noche polar y sol de medianoche', () => {
        assert.equal(sunTimes(new Date(Date.UTC(2026, 11, 21, 12)), 78.22, 15.65).kind, 'polar-night');
        assert.equal(sunTimes(new Date(Date.UTC(2026, 5, 21, 12)), 78.22, 15.65).kind, 'midnight-sun');
        assert.equal(nextSunEvent(new Date(Date.UTC(2026, 11, 21, 12)), 78.22, 15.65), null);
    });

    it('rechaza coordenadas fuera de rango', () => {
        assert.throws(() => sunTimes(new Date(), 95, 0), RangeError);
    });

    it('elige el siguiente evento solar', () => {
        const morning = new Date(Date.UTC(2026, 5, 21, 2));
        assert.equal(nextSunEvent(morning, 40.4168, -3.7038).type, 'sunrise');
        const noon = new Date(Date.UTC(2026, 5, 21, 12));
        assert.equal(nextSunEvent(noon, 40.4168, -3.7038).type, 'sunset');
    });

    it('calcula la fase lunar con lunas conocidas', () => {
        assert.ok(moonPhase(new Date(Date.UTC(2024, 0, 25, 17, 54))).illumination > 0.97);
        assert.ok(moonPhase(new Date(Date.UTC(2024, 0, 11, 11, 57))).illumination < 0.03);
    });

    it('formatea la cuenta atras', () => {
        assert.equal(formatCountdown(359 * 60000), '5h 59m');
        assert.equal(formatCountdown(12 * 60000), '12m');
        assert.equal(formatCountdown(-5), '0m');
    });
});

describe('RSS y Atom', () => {
    const rss = `<?xml version="1.0"?><rss><channel><title>Blog &amp; Co</title>
        <item><title><![CDATA[Primera <b>noticia</b>]]></title><link>https://example.com/1</link>
        <pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate></item>
        <item><title>Peligrosa</title><link>javascript:alert(1)</link></item>
        </channel></rss>`;
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom</title>
        <entry><title>Entrada</title><link rel="alternate" href="https://example.org/a"/>
        <updated>2026-12-07T11:00:00Z</updated></entry></feed>`;

    it('lee RSS limpiando CDATA, etiquetas y entidades', () => {
        const feed = parseFeed(rss);
        assert.equal(feed.title, 'Blog & Co');
        assert.equal(feed.items[0].title, 'Primera noticia');
        assert.equal(feed.items[0].link, 'https://example.com/1');
        assert.equal(feed.items[0].timestamp, Date.UTC(2026, 11, 7, 10));
    });

    it('descarta enlaces que no son http(s)', () => {
        assert.equal(parseFeed(rss).items[1].link, '');
    });

    it('lee Atom', () => {
        const feed = parseFeed(atom);
        assert.deepEqual([feed.title, feed.items[0].link], ['Atom', 'https://example.org/a']);
    });

    it('rechaza contenido que no es un feed', () => {
        assert.throws(() => parseFeed('<html></html>'), Error);
    });

    it('une feeds ordenando por fecha y sin duplicados', () => {
        const merged = mergeFeedItems([parseFeed(rss).items, parseFeed(atom).items, parseFeed(atom).items], 10);
        assert.deepEqual(merged.map(item => item.title), ['Entrada', 'Primera noticia', 'Peligrosa']);
    });

    it('decodifica entidades numericas y filtra listas de feeds', () => {
        assert.equal(decodeEntities('&#233;&#xE9;&lt;'), 'éé<');
        assert.deepEqual(parseFeedList('https://a.com/rss, ftp://x, https://a.com/rss\nhttp://b.org'),
            ['https://a.com/rss', 'http://b.org']);
        assert.equal(formatAge(0, 3 * 3600000), '3h');
    });
});

describe('GitHub', () => {
    const html = `<h2 class="f4">  1,234 contributions
        in the last year</h2>
        <td data-date="2026-12-05" data-level="2" class="day"></td>
        <td class="day" data-level="0" data-date="2026-12-06"></td>
        <td data-date="2026-12-03" data-level="1"></td>
        <td data-date="2026-12-04" data-level="4"></td>
        <td data-date="2026-12-07" data-level="0"></td>`;

    it('valida el usuario', () => {
        assert.equal(buildContributionsUrl('octo-cat'), 'https://github.com/users/octo-cat/contributions');
        assert.throws(() => buildContributionsUrl('../etc'), RangeError);
    });

    it('lee dias y total aunque cambie el orden de los atributos', () => {
        const {total, days} = parseContributions(html);
        assert.equal(total, 1234);
        assert.deepEqual(days.map(day => day.date), ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
        assert.throws(() => parseContributions('<html></html>'), Error);
    });

    it('calcula rachas', () => {
        const {days} = parseContributions(html);
        assert.deepEqual(computeStreaks(days, '2026-12-05'), {current: 3, longest: 3});
        assert.deepEqual(computeStreaks(days, '2026-12-07'), {current: 0, longest: 3});
    });

    it('agrupa en semanas', () => {
        const days = Array.from({length: 20}, (_, index) => ({date: String(index), level: 0}));
        assert.deepEqual(lastWeeks(days, 2).map(week => week.length), [7, 7]);
    });
});

describe('multimedia', () => {
    it('normaliza los metadatos', () => {
        const track = parseMetadata({'xesam:title': 'Delaware', 'xesam:artist': ['Drop Nineteens', ''], 'mpris:length': 302000000});
        assert.deepEqual([track.title, track.artist, track.lengthUs], ['Delaware', 'Drop Nineteens', 302000000]);
        assert.deepEqual(parseMetadata(null).title, '');
    });

    it('prefiere el reproductor que suena y, a igualdad, el preferido', () => {
        const players = [
            {busName: `${MPRIS_PREFIX}firefox.instance1`, status: 'Paused'},
            {busName: `${MPRIS_PREFIX}spotify`, status: 'Paused'},
            {busName: `${MPRIS_PREFIX}vlc`, status: 'Playing'},
        ];
        assert.equal(choosePlayer(players, 'spotify'), `${MPRIS_PREFIX}vlc`);
        assert.equal(choosePlayer(players.slice(0, 2), 'spotify'), `${MPRIS_PREFIX}spotify`);
        assert.equal(choosePlayer(players.slice(0, 2)), `${MPRIS_PREFIX}firefox.instance1`);
        assert.equal(choosePlayer([]), null);
    });

    it('formatea tiempos de pista', () => {
        assert.equal(formatTrackTime(302000000), '5:02');
        assert.equal(formatTrackTime(3725000000), '1:02:05');
    });
});

describe('pomodoro', () => {
    const settings = {workMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, sessionsBeforeLongBreak: 2};

    it('arranca, pausa y conserva el tiempo restante', () => {
        let state = toggle(createPomodoro(settings), 0);
        assert.equal(remainingMs(state, 60000), 24 * 60000);
        state = toggle(state, 60000);
        assert.equal(state.running, false);
        assert.equal(remainingMs(state, 999999), 24 * 60000);
    });

    it('pasa a descanso corto y, tras N sesiones, a descanso largo', () => {
        let state = toggle(createPomodoro(settings), 0);
        let result = tick(state, settings, 25 * 60000);
        assert.deepEqual([result.finished, result.state.phase, result.state.completedSessions],
            [PHASES.WORK, PHASES.SHORT_BREAK, 1]);
        state = toggle(result.state, 0);
        state = tick(state, settings, 5 * 60000).state;
        state = toggle(state, 0);
        result = tick(state, settings, 25 * 60000);
        assert.equal(result.state.phase, PHASES.LONG_BREAK);
    });

    it('no cambia antes de tiempo y reinicia la fase', () => {
        const state = toggle(createPomodoro(settings), 0);
        assert.equal(tick(state, settings, 1000).finished, null);
        assert.equal(resetPhase(state, settings).remainingMs, 25 * 60000);
        assert.throws(() => createPomodoro({...settings, workMinutes: 0}), RangeError);
        assert.equal(formatClock(61000), '01:01');
    });
});

describe('reloj mundial', () => {
    it('filtra zonas validas y genera etiquetas', () => {
        assert.deepEqual(parseZoneList('Europe/Madrid, bad zone, UTC, America/Argentina/Buenos_Aires, Europe/Madrid'),
            ['Europe/Madrid', 'UTC', 'America/Argentina/Buenos_Aires']);
        assert.equal(zoneLabel('America/New_York'), 'New York');
        assert.equal(dayOffsetLabel('2026-12-08', '2026-12-07'), '+1');
        assert.equal(dayOffsetLabel('2026-12-07', '2026-12-07'), '');
    });
});
