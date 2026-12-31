/**
 * Proteccion al importar disposiciones ajenas. Modulo puro.
 */

/**
 * Apaga los widgets que ejecutan comandos: un fichero de otra persona no
 * debe poder lanzar programas hasta que el usuario lo revise y lo active.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @returns {{layout: import('./layoutModel.js').Layout, disabled: number}}
 */
export function disableCommands(layout) {
    let disabled = 0;
    const widgets = layout.widgets.map(entry => {
        if (entry.type !== 'command' || !entry.config.enabled)
            return entry;
        disabled++;
        return {...entry, config: {...entry.config, enabled: false}};
    });
    return {layout: {...layout, widgets}, disabled};
}
