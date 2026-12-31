/**
 * Cambio automatico de perfil por horario o por numero de monitores.
 *
 * Una regla se aplica al empezar a cumplirse, no mientras se cumple: si el
 * usuario carga otro perfil a mano, se respeta hasta el siguiente cambio.
 */

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../core/i18n.js';
import {matchRule, parseRules, ruleKey} from '../core/profileRules.js';
import {parseProfiles, ProfileError, saveProfile, serializeProfiles} from '../core/profiles.js';
import {applyProfile, readProfileSettings} from './settingsSnapshot.js';

const CHECK_SECONDS = 30;
/** Perfil donde se guarda una disposicion que no pertenecia a ninguno. */
const FALLBACK_PROFILE = 'Anterior al cambio automatico';

export class ProfileSwitcher {
    /**
     * @param {object} params
     * @param {Gio.Settings} params.settings
     * @param {import('../core/layoutStore.js').LayoutStore} params.store
     * @param {import('./systemEvents.js').SystemEvents} params.systemEvents
     */
    constructor({settings, store, systemEvents}) {
        this._settings = settings;
        this._store = store;
        this._systemEvents = systemEvents;
        this._timerId = 0;
        this._monitorsId = 0;
        this._rulesId = 0;
        this._unsubscribe = null;
    }

    enable() {
        this._rulesId = this._settings.connect('changed::profile-rules', () => this._onRulesChanged());
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._check());
        this._unsubscribe = this._systemEvents.subscribe({onResume: () => this._check()});
        this._onRulesChanged();
    }

    disable() {
        this._stopTimer();
        if (this._rulesId)
            this._settings.disconnect(this._rulesId);
        if (this._monitorsId)
            Main.layoutManager.disconnect(this._monitorsId);
        this._rulesId = 0;
        this._monitorsId = 0;
        this._unsubscribe?.();
        this._unsubscribe = null;
    }

    _stopTimer() {
        if (this._timerId)
            GLib.source_remove(this._timerId);
        this._timerId = 0;
    }

    /** Sin reglas de horario no hace falta despertar cada poco. */
    _onRulesChanged() {
        this._rules = parseRules(this._settings.get_string('profile-rules'));
        this._stopTimer();
        if (this._rules.some(rule => rule.kind === 'time')) {
            this._timerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, CHECK_SECONDS, () => {
                this._check();
                return GLib.SOURCE_CONTINUE;
            });
        }
        this._check();
    }

    _check() {
        // Mientras se edita, cambiar la disposicion estropearia el trabajo.
        if (this._settings.get_boolean('edit-mode'))
            return;
        const now = GLib.DateTime.new_now_local();
        const rule = matchRule(this._rules, {
            minutes: now.get_hour() * 60 + now.get_minute(),
            monitors: Main.layoutManager.monitors.length,
        });
        const key = ruleKey(rule);
        if (key === this._settings.get_string('applied-rule'))
            return;
        this._settings.set_string('applied-rule', key);
        if (rule)
            this._switchTo(rule.profile);
    }

    /**
     * @param {string} name
     */
    _switchTo(name) {
        const profiles = parseProfiles(this._settings.get_string('profiles'));
        const current = this._settings.get_string('active-profile');
        if (name === current)
            return;
        if (!Object.hasOwn(profiles, name)) {
            console.warn(`[widget-manager] La regla automatica apunta a un perfil que no existe: ${name}`);
            return;
        }
        try {
            // Notas y tareas viven en la disposicion: sin guardarla antes de
            // cambiar se perderia lo escrito desde que se cargo el perfil.
            const target = Object.hasOwn(profiles, current) ? current : FALLBACK_PROFILE;
            const keepsSettings = target === FALLBACK_PROFILE || Boolean(profiles[current].settings);
            const saved = {
                ...this._store.load(),
                ...(keepsSettings ? {settings: readProfileSettings(this._settings)} : {}),
            };
            this._settings.set_string('profiles', serializeProfiles(saveProfile(profiles, target, saved)));
        } catch (error) {
            if (!(error instanceof ProfileError))
                throw error;
            Main.notify('Widget Manager', _`No se cambio de perfil: ${error.message}`);
            return;
        }
        applyProfile(this._settings, this._store, name, profiles[name]);
    }
}
