/**
 * Grupo de preferencias para cambiar de perfil solo, por horario o por
 * numero de monitores.
 */

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {_, N_} from '../core/i18n.js';
import {parseRules, parseTime} from '../core/profileRules.js';
import {parseProfiles, profileNames} from '../core/profiles.js';

const RULES_KEY = 'profile-rules';
const PROFILES_KEY = 'profiles';
const MAX_MONITORS = 8;
const KIND_LABELS = [
    ['time', N_('Por horario')],
    ['monitors', N_('Por numero de monitores')],
];

export class ProfileRulesGroup {
    /**
     * @param {Gio.Settings} settings
     * @param {Adw.PreferencesWindow} window - Destino de los avisos.
     */
    constructor(settings, window) {
        this._settings = settings;
        this._window = window;
        this._rows = [];
        this._names = [];
        this.group = new Adw.PreferencesGroup({
            title: _('Cambio automatico de perfil'),
            description: _('Se aplica la primera regla que se cumpla. Antes de cambiar se guarda la disposicion en el perfil que estuviera cargado.'),
        });
        this.group.add(this._buildAddRow());
        this._refresh();
        const handlerIds = [RULES_KEY, PROFILES_KEY]
            .map(key => settings.connect(`changed::${key}`, () => this._refresh()));
        this.group.connect('destroy', () => handlerIds.forEach(id => settings.disconnect(id)));
    }

    /** @returns {Adw.ExpanderRow} */
    _buildAddRow() {
        this._addRow = new Adw.ExpanderRow({title: _('Anadir regla')});
        this._profileRow = new Adw.ComboRow({title: _('Perfil')});
        const kindRow = new Adw.ComboRow({
            title: _('Cuando'),
            model: Gtk.StringList.new(KIND_LABELS.map(([, label]) => _(label))),
        });
        const fromRow = new Adw.EntryRow({title: _('Desde (HH:MM)'), text: '08:00'});
        const toRow = new Adw.EntryRow({title: _('Hasta (HH:MM)'), text: '18:00'});
        const countRow = new Adw.SpinRow({
            title: _('Monitores conectados'),
            adjustment: new Gtk.Adjustment({lower: 1, upper: MAX_MONITORS, step_increment: 1, value: 2}),
        });
        const syncKind = () => {
            const isTime = KIND_LABELS[kindRow.selected][0] === 'time';
            fromRow.visible = isTime;
            toRow.visible = isTime;
            countRow.visible = !isTime;
        };
        kindRow.connect('notify::selected', syncKind);
        syncKind();

        const button = new Gtk.Button({label: _('Anadir'), halign: Gtk.Align.END, margin_top: 8, margin_bottom: 8, margin_end: 12});
        button.connect('clicked', () => {
            const profile = this._names[this._profileRow.selected];
            if (KIND_LABELS[kindRow.selected][0] === 'monitors') {
                this._addRule({kind: 'monitors', profile, count: countRow.value});
                return;
            }
            const [from, to] = [fromRow.text.trim(), toRow.text.trim()];
            if (parseTime(from) === null || parseTime(to) === null || from === to)
                this._window.add_toast(new Adw.Toast({title: _('Escribe dos horas distintas, por ejemplo 08:00 y 18:00'), timeout: 3}));
            else
                this._addRule({kind: 'time', profile, from, to});
        });
        for (const row of [this._profileRow, kindRow, fromRow, toRow, countRow, button])
            this._addRow.add_row(row);
        return this._addRow;
    }

    /** @returns {Array<import('../core/profileRules.js').ProfileRule>} */
    _load() {
        return parseRules(this._settings.get_string(RULES_KEY));
    }

    /**
     * @param {import('../core/profileRules.js').ProfileRule} rule
     */
    _addRule(rule) {
        this._settings.set_string(RULES_KEY, JSON.stringify([...this._load(), rule]));
    }

    _refresh() {
        this._names = profileNames(parseProfiles(this._settings.get_string(PROFILES_KEY)));
        this._profileRow.model = Gtk.StringList.new(this._names);
        this._addRow.sensitive = this._names.length > 0;
        this._addRow.subtitle = this._names.length > 0 ? '' : _('Guarda antes algun perfil');

        this._rows.forEach(row => this.group.remove(row));
        this._rows = this._load().map((rule, index) => this._buildRuleRow(rule, index));
        this._rows.forEach(row => this.group.add(row));
    }

    /**
     * @param {import('../core/profileRules.js').ProfileRule} rule
     * @param {number} index
     * @returns {Adw.ActionRow}
     */
    _buildRuleRow(rule, index) {
        const when = rule.kind === 'time' ? _`De ${rule.from} a ${rule.to}` : _`Con ${rule.count} monitores`;
        const row = new Adw.ActionRow({
            // Los nombres los escribe el usuario: no son marcado de Pango.
            use_markup: false,
            title: rule.profile,
            subtitle: this._names.includes(rule.profile) ? when : _`${when} (el perfil ya no existe)`,
        });
        const button = new Gtk.Button({
            icon_name: 'user-trash-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: _('Eliminar'),
            css_classes: ['flat'],
        });
        button.connect('clicked', () => this._settings.set_string(RULES_KEY,
            JSON.stringify(this._load().filter((_rule, position) => position !== index))));
        row.add_suffix(button);
        return row;
    }
}
