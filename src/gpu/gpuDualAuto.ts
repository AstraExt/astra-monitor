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
import { GenericGpuInfo } from './gpuMonitor.js';

export type GpuDataMap = Map<string, GenericGpuInfo>;
type GpuSample = GenericGpuInfo | null | undefined;

export const INTEL_PCI = '0000:00:02.0';
export const NVIDIA_PCI = '0000:01:00.0';
export const NVIDIA_ACTIVE_ACTIVITY = 1; // %
export const NVIDIA_ACTIVE_VRAM = 5; // %

const cache: { intel: GpuSample; nvidia: GpuSample } = { intel: null, nvidia: null };

export function rememberGpuData(data: GpuDataMap | null | undefined) {
    if (!data || typeof data.get !== 'function') return;
    const i = data.get(INTEL_PCI);
    if (i) cache.intel = i;
    const n = data.get(NVIDIA_PCI);
    if (n) cache.nvidia = n;
}

export function latestIntel() {
    return cache.intel;
}
export function latestNvidia() {
    return cache.nvidia;
}

function num(v: unknown): number | null {
    if (v == null) return null;
    const n = Number(v);
    return Number.isNaN(n) ? null : n;
}

export function activityOf(g: GpuSample) {
    return g && g.activity ? num(g.activity.GFX) : null;
}
export function vramPercentOf(g: GpuSample) {
    return g && g.vram ? num(g.vram.percent) : null;
}
export function vramUsedOf(g: GpuSample) {
    return g && g.vram ? num(g.vram.used) : null;
}
export function vramTotalOf(g: GpuSample) {
    return g && g.vram ? num(g.vram.total) : null;
}
function sensor(g: GpuSample, name: string) {
    const list = g?.sensors?.list;
    if (!list) return null;
    const s = list.find(x => x && x.name === name);
    return s ? num(s.value) : null;
}
export function clockOf(g: GpuSample) {
    return sensor(g, 'GPU Clock');
}
export function clockMaxOf(g: GpuSample) {
    return sensor(g, 'GPU Clock Max');
}
export function clockPercentOf(g: GpuSample) {
    const c = clockOf(g),
        m = clockMaxOf(g);
    if (c == null || m == null || m <= 0) return null;
    return Math.max(0, Math.min(100, (c / m) * 100));
}

export function nvidiaIsActive(n: GpuSample) {
    if (!n) return false;
    const a = activityOf(n);
    const v = vramPercentOf(n);
    return (a != null && a >= NVIDIA_ACTIVE_ACTIVITY) || (v != null && v >= NVIDIA_ACTIVE_VRAM);
}

// Returns { source: 'nvidia'|'intel', activity: number|null }
export function pickActivitySource() {
    const n = cache.nvidia,
        i = cache.intel;
    if (nvidiaIsActive(n) || !i) return { source: 'nvidia', activity: activityOf(n) };
    return { source: 'intel', activity: activityOf(i) };
}

// Third bar: NVIDIA VRAM % when NVIDIA is active, otherwise Intel GPU clock ratio.
export function pickThirdBar() {
    const n = cache.nvidia,
        i = cache.intel;
    if (nvidiaIsActive(n) || !i) {
        const v = vramPercentOf(n);
        return { kind: 'nvidia-vram', percent: v, used: vramUsedOf(n), total: vramTotalOf(n) };
    }
    return {
        kind: 'intel-clock',
        percent: clockPercentOf(i),
        clock: clockOf(i),
        max: clockMaxOf(i),
    };
}

// Build a history where the NVIDIA slot carries the auto-selected GPU's activity,
// so the stock activity graph draws the active GPU. Carry forward last known values.
export function buildAutoActivityHistory(history: GpuDataMap[], nvidiaPci: string): GpuDataMap[] {
    const out: GpuDataMap[] = [];
    let lastN: GpuSample = null,
        lastI: GpuSample = null;
    for (const node of history || []) {
        if (!node || typeof node.get !== 'function') continue;
        const n = node.get(NVIDIA_PCI);
        const i = node.get(INTEL_PCI);
        if (n) lastN = n;
        if (i) lastI = i;
        let chosen;
        if (nvidiaIsActive(lastN) || !lastI) chosen = activityOf(lastN);
        else chosen = activityOf(lastI);
        if (chosen == null) continue;
        const m = new Map();
        m.set(nvidiaPci, { activity: { GFX: chosen } });
        out.push(m);
    }
    return out;
}

export function formatGB(bytes: number | null) {
    if (bytes == null) return '-';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(0) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}
