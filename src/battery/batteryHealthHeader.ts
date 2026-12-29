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
import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import Header from '../header.js';
import Config from '../config.js';
import Utils from '../utils/utils.js';
import AnimationUtils from '../utils/animationUtils.js';
import MenuBase from '../menu.js';
import BatteryHealthBars from './batteryHealthBars.js';
import BatteryHealthMenu from './batteryHealthMenu.js';
import { readBatteryHealth, readBatteryTime, BatteryHealthInfo } from './batteryInfo.js';

type TooltipMenu = PopupMenu.PopupMenu & {
    actor: St.Widget;
};
type TooltipItem = PopupMenu.PopupMenuItem & {
    actor: St.Widget;
    label: St.Label;
};

export default GObject.registerClass(
    class BatteryHealthHeader extends Header {
        protected timeoutId: number;
        protected info: BatteryHealthInfo | null;
        protected icon!: St.Icon;
        protected bars!: InstanceType<typeof BatteryHealthBars>;
        protected tooltipMenu?: TooltipMenu;
        protected tooltipItem?: TooltipItem;

        constructor() {
            super('Battery Health Header');
            this.timeoutId = 0;
            this.info = null;
            this.buildIcon();
            this.buildBars();
            this.addOrReorderIndicators();
            const menu = new BatteryHealthMenu(this, 0.5, MenuBase.arrowAlignement);
            this.setMenu(menu);
            this.updateHealth();
            // Health changes very slowly; refresh once a minute.
            this.timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
                this.updateHealth();
                return GLib.SOURCE_CONTINUE;
            });
        }
        get showConfig() {
            return 'battery-health-header-show';
        }
        addOrReorderIndicators() {
            for (const widget of [this.icon, this.bars]) {
                if (!widget) continue;
                if (widget.get_parent()) this.remove_child(widget);
                (this as any).box.add_child(widget);
            }
        }
        buildIcon() {
            this.icon = new St.Icon({
                iconName: 'battery-good-symbolic',
                fallbackIconName: 'battery-symbolic',
                style: 'margin-left:2px;margin-right:4px;',
                iconSize: 18,
                yExpand: false,
                yAlign: Clutter.ActorAlign.CENTER,
                xAlign: Clutter.ActorAlign.CENTER,
            });
        }
        buildBars() {
            this.bars = new BatteryHealthBars({
                numBars: 1,
                header: true,
                mini: true,
                width: 1,
            });
            this.bars.connect('notify::allocation', () => {
                this.updateBars();
            });
        }
        updateBars() {
            if (!this.bars || !this.info) return;
            this.bars.setHealth(this.info.health);
        }
        updateHealth() {
            try {
                this.info = readBatteryHealth();
                this.updateBars();
                const menu = this.getMenu() as BatteryHealthMenu | null;
                if (menu?.refresh) menu.refresh();
                this.updateTooltip();
            } catch (e: any) {
                Utils.error('Battery health update failed', e);
            }
        }
        override update() {
            this.updateHealth();
        }
        detailLines() {
            const i = this.info;
            if (!i) return ['Battery Health: -'];
            const time = readBatteryTime();
            return [
                'Battery Health: ' + i.health.toFixed(1) + '%',
                'Full: ' +
                    i.full.toFixed(1) +
                    ' ' +
                    i.unit +
                    ' / Design: ' +
                    i.design.toFixed(1) +
                    ' ' +
                    i.unit,
                'Wear: ' + i.wear.toFixed(1) + '%',
                'Cycles: ' + (i.cycles != null ? i.cycles : 'N/A (not reported by BMS)'),
                time.label + ': ' + time.value,
            ];
        }
        override createTooltip() {
            this.tooltipMenu = new PopupMenu.PopupMenu(this, 0.5, St.Side.TOP) as TooltipMenu;
            Main.uiGroup.add_child(this.tooltipMenu.actor);
            this.tooltipMenu.actor.add_style_class_name('astra-monitor-tooltip-menu');
            this.tooltipMenu.actor.xExpand = true;
            this.tooltipMenu.actor.hide();
            this.tooltipItem = new PopupMenu.PopupMenuItem('', {
                reactive: true,
                style_class: 'astra-monitor-tooltip-item',
            }) as TooltipItem;
            this.tooltipItem.actor.xExpand = true;
            this.tooltipItem.actor.xAlign = Clutter.ActorAlign.CENTER;
            this.tooltipItem.sensitive = true;
            this.tooltipMenu.addMenuItem(this.tooltipItem);
        }
        updateTooltip() {
            if (!this.tooltipItem) return;
            if (!this.tooltipMenu) return;
            this.tooltipItem.label.text = this.detailLines().join('\n');
            const width = this.tooltipItem.get_preferred_width(-1)[1] + 30;
            this.tooltipMenu.actor.set_width(width);
        }
        override showTooltip() {
            if (!this.tooltipMenu) return;
            if (this.getMenu()?.isOpen) return;
            this.updateHealth();
            this.tooltipMenu.open(AnimationUtils.getMenuParams(false));
        }
        override hideTooltip() {
            if (!this.tooltipMenu) return;
            this.tooltipMenu.close(AnimationUtils.getMenuParams(false));
        }
        override click() {
            this.hideTooltip();
            super.click();
        }
        override destroy() {
            if (this.timeoutId) {
                GLib.source_remove(this.timeoutId);
                this.timeoutId = 0;
            }
            Config.clear(this);
            if (this.tooltipMenu) {
                this.tooltipMenu.close(AnimationUtils.getMenuParams(false));
                Main.uiGroup.remove_child(this.tooltipMenu.actor);
                this.tooltipMenu.destroy();
                this.tooltipMenu = undefined;
            }
            if (this.bars) {
                this.bars.destroy();
                this.bars = undefined as any;
            }
            super.destroy();
        }
    }
);
