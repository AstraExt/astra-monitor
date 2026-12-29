/*!
 * Copyright (C) 2023 Lju
 *
 * This file is part of Astra Monitor extension for GNOME Shell.
 * [https://github.com/AstraExt/astra-monitor]
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 */

import Clutter from 'gi://Clutter';
import MenuBase from '../menu.js';
import Grid from '../grid.js';
import AnimationUtils from '../utils/animationUtils.js';
import { readBatteryHealth, readBatteryTime } from './batteryInfo.js';
import St from 'gi://St';

export default class BatteryHealthMenu extends MenuBase {
    protected rows: Record<string, St.Label>;
    protected timeLabel!: St.Label;

    constructor(sourceActor: St.Widget, arrowAlignment: number, arrowSide: St.Side) {
        super(sourceActor, arrowAlignment, { name: 'Battery Health Menu', arrowSide });
        this.addMenuSection('Battery Health');
        const grid = new Grid({ numCols: 2 });
        this.rows = {};
        const addRow = (key: string, name: string) => {
            const n = new St.Label({
                text: name,
                styleClass: 'astra-monitor-menu-cmd-name',
                xExpand: true,
                yAlign: Clutter.ActorAlign.CENTER,
            });
            const v = new St.Label({
                text: '-',
                styleClass: 'astra-monitor-menu-cmd-usage',
                xExpand: true,
                xAlign: Clutter.ActorAlign.END,
                yAlign: Clutter.ActorAlign.CENTER,
            });
            grid.addToGrid(n);
            grid.addToGrid(v);
            this.rows[key] = v;
            if (key === 'time') this.timeLabel = n;
        };
        addRow('health', 'Battery Health');
        addRow('full', 'Full Capacity');
        addRow('design', 'Design Capacity');
        addRow('wear', 'Wear');
        addRow('cycles', 'Cycle Count');
        addRow('time', 'Time Left on Charge');
        this.addToMenu(grid, 2);
        this.addUtilityButtons('processor');
        this.refresh();
    }
    refresh() {
        const info = readBatteryHealth();
        if (!info) {
            for (const k of Object.keys(this.rows)) this.rows[k].text = '-';
            return;
        }
        this.rows.health.text = info.health.toFixed(1) + '%';
        this.rows.full.text = info.full.toFixed(1) + ' ' + info.unit;
        this.rows.design.text = info.design.toFixed(1) + ' ' + info.unit;
        this.rows.wear.text = info.wear.toFixed(1) + '%';
        this.rows.cycles.text =
            info.cycles != null ? String(info.cycles) : 'N/A (not reported by BMS)';
        const time = readBatteryTime();
        this.timeLabel.text = time.label;
        this.rows.time.text = time.value;
    }
    override async onOpen() {
        this.refresh();
    }
    override destroy() {
        this.close(AnimationUtils.getMenuParams(false));
        super.destroy();
    }
}
