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
import GraphBase, { GraphProps } from '../graph.js';
import { GenericGpuInfo } from './gpuMonitor.js';
import Utils, { Color } from '../utils/utils.js';
import Config from '../config.js';

type GpuSample = GenericGpuInfo | null | undefined;
type HistoryData = Map<string, GenericGpuInfo>;

export function getGpuTemperature(gpuData: GpuSample): { value: number; unit: string } | null {
    const list = gpuData?.sensors?.list;
    if (!list || !list.length) return null;
    const pick = (pred: (n: string) => boolean) =>
        list.find(
            s =>
                s &&
                typeof s.name === 'string' &&
                pred(s.name) &&
                s.value != null &&
                !Number.isNaN(Number(s.value))
        );
    const s =
        pick(n => n === 'GPU Temp') ||
        pick(n => /junction/i.test(n) && /temp/i.test(n)) ||
        pick(n => /temp/i.test(n) && !/max|throttle|target|slow|shutdown/i.test(n));
    if (!s) return null;
    const unit = String(s.unit || '');
    return { value: Number(s.value), unit: unit.includes('F') ? '\u00b0F' : '\u00b0C' };
}

export default GObject.registerClass(
    class GpuTempGraph extends GraphBase<HistoryData> {
        private colors!: Color[];
        private bgColor!: Color;

        constructor(params: GraphProps) {
            super(params);
            Config.connect(
                this,
                'changed::gpu-header-activity-graph-color1',
                this.setStyle.bind(this)
            );
        }
        setStyle() {
            const lightTheme = Utils.themeStyle === 'light';
            this.colors = [
                Utils.parseRGBA(
                    Config.get_string('gpu-header-activity-graph-color1'),
                    'rgba(29,172,214,1.0)'
                ),
            ];
            let bg = 'rgba(0,0,0,0.2)';
            if (lightTheme) bg = 'rgba(255,255,255,0.2)';
            this.bgColor = Utils.parseRGBA(bg);
        }
        repaint() {
            const historyLength = this.history ? this.history.length : 0;
            const [width, height] = this.historyChart.get_surface_size();
            const ctx = this.historyChart.get_context();
            this.setupClipping(ctx, width, height, 4);
            ctx.setSourceRGBA(
                this.bgColor.red,
                this.bgColor.green,
                this.bgColor.blue,
                this.bgColor.alpha
            );
            ctx.rectangle(0, 0, width, height);
            ctx.fill();
            if (this.history && this.history.length > 0) {
                const pointSpacing = width / (this.historyLimit - 1);
                const baseX = (this.historyLimit - historyLength) * pointSpacing;
                const mainGpu = Utils.gpuMonitor.getMainGpu();
                const mainPci = Utils.getPCI(mainGpu);
                ctx.setSourceRGBA(
                    this.colors[0].red,
                    this.colors[0].green,
                    this.colors[0].blue,
                    this.colors[0].alpha
                );
                const totalFunc = (node: HistoryData) => {
                    if (!node || !mainGpu) return 0;
                    const t = getGpuTemperature(node.get(mainPci));
                    if (!t) return 0;
                    return Math.max(0, Math.min(1, t.value / 100.0));
                };
                this.drawGraph(ctx, this.history, totalFunc, baseX, 0, height, pointSpacing);
            }
            ctx.$dispose();
        }
        override destroy() {
            Config.clear(this);
            super.destroy();
        }
    }
);
