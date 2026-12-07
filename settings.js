import GLib from 'gi://GLib';

export const SIZES = [
    ['Mini', 0.4], ['Compacto', 0.55], ['Pequeño', 0.75],
    ['Mediano', 1], ['Grande', 1.25],
];

export const PALETTES = {
    gruvbox: {
        name: 'Gruvbox', background: '#282828', border: '#665c54',
        text: '#ebdbb2', off: '#3c3836', primary: '#fabd2f', secondary: '#fb4934',
    },
    matrix: {
        name: 'Matrix', background: '#08120d', border: '#28603e',
        text: '#c3ffd6', off: '#163120', primary: '#66ff99', secondary: '#28c764',
    },
    kawai: {
        name: 'Kawai', background: '#fcecf4', border: '#b983a9',
        text: '#502d51', off: '#eacfe1', primary: '#a563d3', secondary: '#dc4e91',
    },
    minimal: {
        name: 'Minimalista', background: '#181a1d', border: '#6c7179',
        text: '#f1f2f4', off: '#353940', primary: '#f2f3f5', secondary: '#aeb8c6',
    },
};

const THEMES = Object.keys(PALETTES);

const FIELDS = [
    ['corner', 'integer', 1, v => v >= 0 && v <= 3],
    ['powered', 'boolean', true],
    ['visible', 'boolean', true],
    ['digital', 'boolean', false],
    ['size', 'double', 1, v => SIZES.some(([, size]) => size === v)],
    ['opacity', 'integer', 100, v => v >= 10 && v <= 100],
    ['layer', 'string', 'above', v => ['above', 'below'].includes(v)],
    ['face', 'string', 'berlin', v => ['berlin', 'binary'].includes(v)],
    ['orientation', 'string', 'horizontal', v => ['horizontal', 'vertical'].includes(v)],
    ['berlin-theme', 'string', 'gruvbox', v => THEMES.includes(v)],
    ['binary-theme', 'string', 'gruvbox', v => THEMES.includes(v)],
    ['deadline', 'int64', 0, v => Number.isSafeInteger(v) && v >= 0],
];

export class ClockSettings {
    constructor() {
        this._path = GLib.build_filenamev([GLib.get_user_config_dir(), 'berlin-clock.ini']);
        const file = new GLib.KeyFile();
        try {
            file.load_from_file(this._path, GLib.KeyFileFlags.NONE);
        } catch {
            // A new installation can start without a configuration file.
        }
        for (const [key, type, fallback, valid] of FIELDS) {
            this[key] = fallback;
            try {
                const value = file[`get_${type}`]('Clock', key);
                if (!valid || valid(value))
                    this[key] = value;
            } catch {
                // Read each field independently so earlier versions keep their settings.
            }
        }
    }

    save() {
        const file = new GLib.KeyFile();
        for (const [key, type] of FIELDS)
            file[`set_${type}`]('Clock', key, this[key]);

        try {
            GLib.mkdir_with_parents(GLib.get_user_config_dir(), 0o700);
            file.save_to_file(this._path);
        } catch (error) {
            console.warn(`Berlin Clock: ${error.message}`);
        }
    }
}
