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

import GObject from 'gi://GObject';
import BarsBase, { BarProps } from '../bars.js';
import Config from '../config.js';

export default GObject.registerClass(
    class BatteryHealthBars extends BarsBase {
        constructor(params: BarProps) {
            if (params.layers === undefined) params.layers = 2;
            super(params);
            Config.connect(this, 'changed::processor-header-bars-color1', this.setStyle.bind(this));
            Config.connect(this, 'changed::processor-header-bars-color2', this.setStyle.bind(this));
        }
        setStyle() {
            super.setStyle();
            this.colors = [
                Config.get_string('processor-header-bars-color1') || 'rgb(224,27,36)',
                Config.get_string('processor-header-bars-color2') || 'rgb(248,228,92)',
            ];
        }
        // health: 0..100. Bottom layer = health, top layer = wear.
        setHealth(health: number | null | undefined) {
            if (health == null || Number.isNaN(health)) {
                this.updateBars([]);
                return;
            }
            const h = Math.max(0, Math.min(100, health)) / 100;
            this.updateBars([
                [
                    { color: 0, value: h },
                    { color: 1, value: 1 - h },
                ],
            ]);
        }
    }
);
