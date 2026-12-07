/**
 * Dibujo de la rejilla en modo edicion.
 */

import GObject from 'gi://GObject';
import St from 'gi://St';

const CELL_ALPHA = 0.08;
const CELL_RADIUS = 6;

export const GridOverlay = GObject.registerClass(
class GridOverlay extends St.DrawingArea {
    _init() {
        super._init({style_class: 'wm-grid-overlay', reactive: false});
        this._geometry = null;
        this.connect('repaint', () => this._onRepaint());
    }

    /**
     * @param {import('../core/gridEngine.js').GridGeometry} geometry
     */
    setGeometry(geometry) {
        this._geometry = geometry;
        this.queue_repaint();
    }

    _onRepaint() {
        const cr = this.get_context();
        try {
            if (this._geometry)
                this._drawCells(cr, this._geometry);
        } finally {
            // Sin $dispose el contexto de Cairo se libera tarde y GNOME
            // Shell avisa de fugas en el journal.
            cr.$dispose();
        }
    }

    /**
     * @param {object} cr - Contexto de Cairo.
     * @param {import('../core/gridEngine.js').GridGeometry} geometry
     */
    _drawCells(cr, geometry) {
        cr.setSourceRGBA(1, 1, 1, CELL_ALPHA);
        const size = geometry.cellSize;
        for (let row = 0; row < geometry.rows; row++) {
            for (let col = 0; col < geometry.cols; col++) {
                const {x, y} = geometry.cellToPixel(col, row);
                roundedRect(cr, x, y, size, size, Math.min(CELL_RADIUS, size / 4));
                cr.fill();
            }
        }
    }
});

/**
 * @param {object} cr
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {number} radius
 */
function roundedRect(cr, x, y, width, height, radius) {
    cr.newSubPath();
    cr.arc(x + width - radius, y + radius, radius, -Math.PI / 2, 0);
    cr.arc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2);
    cr.arc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI);
    cr.arc(x + radius, y + radius, radius, Math.PI, 3 * Math.PI / 2);
    cr.closePath();
}
