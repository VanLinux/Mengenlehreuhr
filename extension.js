import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {berlinLights, binaryBits, formatDuration, parseDuration, timerState} from './clock.js';
import {ClockSettings, PALETTES, SIZES} from './settings.js';

const CORNERS = ['Superior izquierda', 'Superior derecha', 'Inferior izquierda', 'Inferior derecha'];
const ALARM_GREEN = '#53f57d';

export default class BerlinClock extends Extension {
    enable() {
        try {
            this._settings = new ClockSettings();
            this._modernLayout = Number.parseInt(Config.PACKAGE_VERSION, 10) >= 48;
            this._timer = 0;
            this._lightStyles = new WeakMap();
            this._createPanel();
            this._createWidget();
            this._updateLayer();
            this._applyAppearance();
            this._refresh();

            this._monitorSignal = Main.layoutManager.connect('monitors-changed', () => {
                if (this._layer === 'below')
                    this._widget.get_parent()?.set_child_above_sibling(this._widget, null);
                this._position();
            });
            this._workAreaSignal = global.display.connect('workareas-changed', () => this._position());
            this._overviewSignals = ['showing', 'hidden'].map(signal =>
                Main.overview.connect(signal, () => this._updateVisibility()));
        } catch (error) {
            this.disable();
            throw error;
        }
    }

    _box(vertical, properties = {}) {
        const box = new St.BoxLayout(properties);
        this._orient(box, vertical);
        return box;
    }

    _orient(box, vertical) {
        if (this._modernLayout)
            box.orientation = vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        else
            box.vertical = vertical;
    }

    _createPanel() {
        this._button = new PanelMenu.Button(0.0, 'Berlin Clock');
        this._panelIcon = new St.Icon({
            icon_name: 'preferences-system-time-symbolic',
            style_class: 'system-status-icon',
        });
        this._button.add_child(this._panelIcon);
        Main.panel.addToStatusArea(this.uuid, this._button);
        const menu = this._button.menu;

        this._timerAction = menu.addAction('Configurar temporizador…', () => this._onClockClick());
        this._cancelAction = menu.addAction('Cancelar cuenta regresiva', () => this._clearTimer());
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._powerAction = menu.addAction('Apagar reloj', () =>
            this._set('powered', !this._settings.powered));

        const visible = new PopupMenu.PopupSwitchMenuItem('Mostrar reloj', this._settings.visible);
        visible.connect('toggled', (_item, value) => this._set('visible', value));
        menu.addMenuItem(visible);

        this._digitalSwitch = new PopupMenu.PopupSwitchMenuItem('Hora numérica', this._settings.digital);
        this._digitalSwitch.connect('toggled', (_item, value) => this._set('digital', value));
        menu.addMenuItem(this._digitalSwitch);

        this._choices = [];
        this._addChoices('Tipo de reloj', [['Berlín', 'berlin'], ['Binario', 'binary']], 'face');
        this._binaryOrientation = this._addChoices('Orientación del binario', [
            ['Horizontal (dos filas)', 'horizontal'],
            ['Vertical (dos columnas)', 'vertical'],
        ], 'orientation');
        this._addChoices('Tema del reloj', Object.entries(PALETTES).map(([id, palette]) =>
            [palette.name, id]), () => `${this._settings.face}-theme`);
        this._addChoices('Posición', CORNERS.map((name, index) => [name, index]), 'corner');
        this._addChoices('Capa', [['Siempre por encima', 'above'], ['Siempre por debajo', 'below']], 'layer');
        this._addChoices('Tamaño', SIZES, 'size');
        this._createOpacityControl(menu);
    }

    _addChoices(title, choices, setting) {
        const key = typeof setting === 'function' ? setting : () => setting;
        const submenu = new PopupMenu.PopupSubMenuMenuItem(title);
        this._button.menu.addMenuItem(submenu);
        const items = choices.map(([label, value]) => [
            submenu.menu.addAction(label, () => this._set(key(), value)), value,
        ]);
        this._choices.push({key, items});
        return submenu;
    }

    _createOpacityControl(menu) {
        const item = new PopupMenu.PopupBaseMenuItem({activate: false, can_focus: false});
        const slider = new Slider((this._settings.opacity - 10) / 90);
        slider.accessible_name = 'Opacidad del reloj';
        slider.x_expand = true;
        const readout = new St.Label({y_align: Clutter.ActorAlign.CENTER});
        const update = () => {
            const percent = Math.round(10 + slider.value * 90);
            readout.text = `${percent}%`;
            if (this._settings.opacity !== percent) {
                this._settings.opacity = percent;
                this._updateOpacity();
                this._queueSave();
            }
        };
        item.add_child(new St.Label({text: 'Opacidad', y_align: Clutter.ActorAlign.CENTER}));
        item.add_child(slider);
        item.add_child(readout);
        menu.addMenuItem(item);
        slider.connect('notify::value', update);
        update();
    }

    _createWidget() {
        this._frame = this._box(true);
        this._widget = new St.Button({
            child: this._frame,
            can_focus: true,
            reactive: true,
            track_hover: true,
            style_class: 'vanlinux-clock',
        });
        this._widget.connect('clicked', () => this._onClockClick());

        this._berlin = this._box(true);
        const top = this._box(false, {x_align: Clutter.ActorAlign.CENTER});
        this._seconds = new St.Widget();
        top.add_child(this._seconds);
        this._berlin.add_child(top);
        this._berlinRows = [4, 4, 11, 4].map(length => this._makeLights(this._berlin, length));
        this._digital = new St.Label({style_class: 'vanlinux-clock-label'});
        this._berlin.add_child(this._digital);
        this._frame.add_child(this._berlin);

        this._binary = this._box(true, {x_align: Clutter.ActorAlign.CENTER});
        this._binaryRows = [this._makeLights(this._binary, 6), this._makeLights(this._binary, 6)];
        this._frame.add_child(this._binary);

        this._countdown = new St.Label({
            style_class: 'vanlinux-clock-label vanlinux-clock-countdown',
            visible: false,
        });
        this._frame.add_child(this._countdown);
    }

    _makeLights(container, length) {
        const box = this._box(false);
        const lights = Array.from({length}, () => {
            const light = new St.Widget({x_expand: true, y_expand: true});
            box.add_child(light);
            return light;
        });
        container.add_child(box);
        return {box, lights};
    }

    _set(key, value) {
        if (value === this._settings[key])
            return;

        this._settings[key] = value;
        if (key === 'layer')
            this._updateLayer();
        if (key === 'powered' && !value) {
            this._dialog?.close();
            this._flashing = false;
            this._expired = false;
            this._panelIcon.set_style(null);
        }
        this._applyAppearance();
        this._refresh();
        if (key === 'powered')
            this._saveNow();
        else
            this._queueSave();
    }

    _updateLayer() {
        const layout = Main.layoutManager;
        const parent = this._widget.get_parent();
        if (this._layer === 'above')
            layout.removeChrome(this._widget);
        else
            parent?.remove_child(this._widget);

        const desktop = layout._backgroundGroup;
        if (this._settings.layer === 'below' && desktop) {
            desktop.add_child(this._widget);
            this._layer = 'below';
        } else {
            layout.addChrome(this._widget, {affectsStruts: false, trackFullscreen: false});
            this._layer = 'above';
        }
    }

    _applyAppearance() {
        const {face, orientation, size} = this._settings;
        const berlin = face === 'berlin';
        this._palette = PALETTES[this._settings[`${face}-theme`]];
        this._styleKey = null;
        this._updateSurface(Boolean(this._flashing));
        this._updateOpacity();

        this._berlin.visible = berlin;
        this._binary.visible = !berlin;
        this._digital.visible = this._settings.digital;
        this._digitalSwitch.visible = berlin;
        this._binaryOrientation.visible = !berlin;
        for (const {key, items} of this._choices) {
            for (const [item, value] of items) {
                item.setOrnament(this._settings[key()] === value
                    ? PopupMenu.Ornament.DOT
                    : PopupMenu.Ornament.NONE);
            }
        }

        this._frame.set_style(`spacing: ${6 * size}px;`);
        this._berlin.set_style(`spacing: ${5 * size}px;`);
        this._seconds.set_size(24 * size, 24 * size);
        this._berlinRows.forEach(({box, lights}) => {
            box.set_style(`spacing: ${4 * size}px;`);
            const width = lights.length === 11 ? 19 : 59.25;
            lights.forEach(light => light.set_size(width * size, 22 * size));
        });

        const vertical = orientation === 'vertical';
        this._orient(this._binary, !vertical);
        this._binary.set_style(`spacing: ${10 * size}px;`);
        this._binaryRows.forEach(({box, lights}) => {
            this._orient(box, vertical);
            box.set_style(`spacing: ${6 * size}px;`);
            lights.forEach(light => light.set_size(28 * size, 28 * size));
        });

        this._updateVisibility();
        this._drawTime(new Date());
        this._position();
    }

    _position() {
        const layout = Main.layoutManager;
        if (!layout.primaryMonitor || !this._widget.visible)
            return;

        const area = layout.getWorkAreaForMonitor(layout.primaryIndex);
        const [, width] = this._widget.get_preferred_width(-1);
        const [, height] = this._widget.get_preferred_height(width);
        const {corner} = this._settings;
        const margin = 18;
        const left = area.x + margin;
        const top = area.y + margin;
        const x = corner % 2 ? Math.max(left, area.x + area.width - width - margin) : left;
        const y = corner >= 2 ? Math.max(top, area.y + area.height - height - margin) : top;
        this._widget.set_position(Math.round(x), Math.round(y));
    }

    _updateVisibility() {
        this._widget.visible = this._settings.powered &&
            (this._settings.visible || this._expired) && !Main.overview.visible;
        this._position();
    }

    _updateOpacity() {
        const percent = this._expired ? Math.max(80, this._settings.opacity) : this._settings.opacity;
        this._widget.opacity = Math.round(percent * 255 / 100);
    }

    _updateSurface(flash) {
        const size = this._settings.size;
        const palette = this._palette;
        const background = flash ? '#063c1f' : palette.background;
        const border = flash ? ALARM_GREEN : palette.border;
        this._widget.set_style(`padding: ${12 * size}px; border-radius: ${12 * size}px;
            background-color: ${background}; border-color: ${border};`);
        const label = `font-size: ${Math.max(9, 13 * size)}px;`;
        this._digital.set_style(`${label} color: ${flash ? ALARM_GREEN : palette.text};`);
        this._countdown.set_style(`${label} color: ${flash ? ALARM_GREEN : palette.text};`);
    }

    _light(actor, color, round = false) {
        const background = this._flashing && color !== 'off' ? ALARM_GREEN : this._palette[color];
        const radius = round ? 999 : Math.max(2, 4 * this._settings.size);
        const style = `background-color: ${background}; border-radius: ${radius}px;`;
        if (this._lightStyles.get(actor) !== style) {
            actor.set_style(style);
            this._lightStyles.set(actor, style);
        }
    }

    _refresh() {
        if (this._timer) {
            GLib.Source.remove(this._timer);
            this._timer = 0;
        }

        const powered = this._settings.powered;
        this._powerAction.label.text = powered ? 'Apagar reloj' : 'Encender reloj';
        this._timerAction.sensitive = powered;
        if (!powered) {
            this._timerAction.label.text = 'Enciende el reloj para usar el temporizador';
            this._cancelAction.visible = Boolean(this._settings.deadline);
            return;
        }

        this._tick();
        const now = Date.now();
        let delay = Infinity;
        if (this._expired) {
            const remaining = 500000 - GLib.get_monotonic_time() % 500000;
            delay = Math.ceil(remaining / 1000);
        } else {
            if (this._settings.visible) {
                const period = this._settings.face === 'berlin' ? 1000 : 60000;
                delay = period - now % period;
            }
            if (this._settings.deadline) {
                const remaining = Math.max(1, this._settings.deadline - now);
                const nextSecond = remaining % 1000 || 1000;
                delay = Math.min(delay, nextSecond, remaining);
            }
        }
        if (!Number.isFinite(delay))
            return;

        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(1, delay), () => {
            this._timer = 0;
            this._refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    _drawTime(now) {
        const hours = now.getHours();
        const minutes = now.getMinutes();
        const seconds = now.getSeconds();
        const {face} = this._settings;
        const time = [hours, minutes, seconds];
        const key = (face === 'berlin' ? time : time.slice(0, 2)).join(':') + '/' + this._flashing;
        if (key === this._styleKey)
            return;
        this._styleKey = key;

        if (face === 'binary') {
            [hours, minutes].forEach((value, row) => binaryBits(value).forEach((on, bit) => {
                const color = row === 0 ? 'primary' : 'secondary';
                this._light(this._binaryRows[row].lights[bit], on ? color : 'off', true);
            }));
            return;
        }

        this._light(this._seconds, seconds % 2 === 0 ? 'primary' : 'off', true);
        const counts = berlinLights(hours, minutes);
        this._berlinRows.forEach(({lights}, row) => lights.forEach((light, index) => {
            const accented = row < 2 || (row === 2 && (index + 1) % 3 === 0);
            const color = accented ? 'secondary' : 'primary';
            this._light(light, index < counts[row] ? color : 'off');
        }));
        this._digital.text = time.map(value => String(value).padStart(2, '0')).join(':');
    }

    _tick() {
        const now = new Date();
        const {seconds, expired} = timerState(this._settings.deadline, now.getTime());
        const timerChanged = expired !== this._expired;
        if (timerChanged) {
            this._expired = expired;
            if (expired)
                this._dialog?.close();
            this._updateOpacity();
            this._updateVisibility();
        }
        const flash = expired && Math.floor(GLib.get_monotonic_time() / 500000) % 2 === 0;
        if (flash !== this._flashing) {
            this._flashing = flash;
            this._updateSurface(flash);
            this._panelIcon.set_style(flash ? `color: ${ALARM_GREEN};` : null);
        }
        this._drawTime(now);

        const label = expired ? 'Tiempo agotado' : seconds ? formatDuration(seconds) : '';
        this._timerAction.label.text = expired
            ? 'Detener parpadeo'
            : seconds ? `Temporizador · ${label}` : 'Configurar temporizador…';
        this._cancelAction.visible = seconds > 0;
        if (timerChanged || this._countdown.text !== label) {
            this._countdown.text = label;
            this._countdown.visible = Boolean(label);
            this._widget.accessible_name = expired
                ? 'Tiempo agotado. Detener parpadeo'
                : `Configurar temporizador${seconds ? '. Tiempo restante: ' + label : ''}`;
            this._position();
        }
    }

    _onClockClick() {
        if (!this._settings.powered)
            return;
        this._refresh();
        if (this._expired) {
            this._clearTimer();
            return;
        }
        if (this._dialog)
            return;

        this._button.menu.close();
        const dialog = new ModalDialog.ModalDialog({styleClass: 'vanlinux-clock-dialog'});
        this._dialog = dialog;
        dialog.connect('destroy', () => {
            if (this._dialog === dialog)
                this._dialog = null;
        });

        const content = this._box(true, {style_class: 'vanlinux-clock-fields'});
        content.add_child(new St.Label({text: 'Temporizador', style_class: 'vanlinux-clock-title'}));
        content.add_child(new St.Label({
            text: 'Escribe minutos (5), M:SS (0:30) o H:MM:SS (1:15:00).',
        }));
        const entry = new St.Entry({
            hint_text: 'Duración',
            accessible_name: 'Duración del temporizador',
            can_focus: true,
            x_expand: true,
        });
        content.add_child(entry);
        const error = new St.Label({style_class: 'vanlinux-clock-error', visible: false});
        content.add_child(error);
        dialog.contentLayout.add_child(content);

        const start = () => {
            const seconds = parseDuration(entry.get_text());
            if (!seconds) {
                error.text = 'Escribe una duración entre 1 segundo y 99:59:59.';
                error.show();
                entry.grab_key_focus();
                return;
            }
            this._settings.deadline = Date.now() + seconds * 1000;
            this._saveNow();
            this._refresh();
            dialog.close();
        };
        dialog.addButton({label: 'Cerrar', key: Clutter.KEY_Escape, action: () => dialog.close()});
        if (this._settings.deadline) {
            dialog.addButton({label: 'Cancelar cuenta', action: () => {
                this._clearTimer();
                dialog.close();
            }});
        }
        dialog.addButton({label: this._settings.deadline ? 'Reiniciar' : 'Iniciar', isDefault: true, action: start});
        entry.clutter_text.connect('activate', start);
        dialog.setInitialKeyFocus(entry);
        if (!dialog.open())
            dialog.destroy();
    }

    _clearTimer() {
        this._settings.deadline = 0;
        this._saveNow();
        this._refresh();
    }

    _queueSave() {
        if (this._saveId)
            GLib.Source.remove(this._saveId);
        this._saveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => {
            this._saveId = 0;
            this._settings.save();
            return GLib.SOURCE_REMOVE;
        });
    }

    _saveNow() {
        if (this._saveId) {
            GLib.Source.remove(this._saveId);
            this._saveId = 0;
        }
        this._settings.save();
    }

    disable() {
        if (this._saveId)
            this._saveNow();
        if (this._timer) {
            GLib.Source.remove(this._timer);
            this._timer = 0;
        }
        if (this._monitorSignal) {
            Main.layoutManager.disconnect(this._monitorSignal);
            this._monitorSignal = 0;
        }
        if (this._workAreaSignal) {
            global.display.disconnect(this._workAreaSignal);
            this._workAreaSignal = 0;
        }
        for (const signal of this._overviewSignals ?? [])
            Main.overview.disconnect(signal);
        this._overviewSignals = null;
        if (this._dialog) {
            this._dialog.close();
            this._dialog?.destroy();
        }
        if (this._layer === 'above')
            Main.layoutManager.removeChrome(this._widget);
        this._widget?.destroy();
        this._button?.destroy();
        this._widget = null;
        this._button = null;
        this._layer = null;
        this._settings = null;
        this._styleKey = null;
        this._expired = undefined;
        this._flashing = undefined;
        this._lightStyles = null;
    }
}
