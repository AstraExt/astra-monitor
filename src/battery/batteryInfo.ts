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

import GLib from 'gi://GLib';

function readText(path: string): string | null {
    try {
        const [ok, bytes] = GLib.file_get_contents(path);
        if (!ok) return null;
        return new TextDecoder().decode(bytes).trim();
    } catch (_e) {
        return null;
    }
}
function readNumber(path: string): number | null {
    const t = readText(path);
    if (t == null || t === '') return null;
    const n = parseFloat(t);
    return Number.isFinite(n) ? n : null;
}
function findBatteryDir(): string | null {
    const base = '/sys/class/power_supply';
    let dir: GLib.Dir;
    try {
        dir = GLib.Dir.open(base, 0);
    } catch (_e) {
        return null;
    }
    let found = null;
    let name: string | null;
    while ((name = dir.read_name()) !== null) {
        if (!name.startsWith('BAT')) continue;
        const path = base + '/' + name;
        const type = readText(path + '/type');
        if (type && type !== 'Battery') continue;
        found = path;
        break;
    }
    dir.close();
    return found;
}

// Reads battery HEALTH data (full vs design capacity), not the current charge level.
export type BatteryHealthInfo = {
    health: number;
    wear: number;
    full: number;
    design: number;
    unit: string;
    cycles: number | null;
};

export function readBatteryHealth(): BatteryHealthInfo | null {
    const dir = findBatteryDir();
    if (!dir) return null;
    let full: number | null = null,
        design: number | null = null,
        unit = 'Wh';
    const ef = readNumber(dir + '/energy_full');
    const ed = readNumber(dir + '/energy_full_design');
    if (ef != null && ed != null && ef > 0 && ed > 0) {
        full = ef / 1e6;
        design = ed / 1e6;
        unit = 'Wh';
    } else {
        const cf = readNumber(dir + '/charge_full');
        const cd = readNumber(dir + '/charge_full_design');
        if (cf != null && cd != null && cf > 0 && cd > 0) {
            const v = readNumber(dir + '/voltage_min_design');
            if (v != null && v > 0) {
                full = (cf * v) / 1e12;
                design = (cd * v) / 1e12;
                unit = 'Wh';
            } else {
                full = cf / 1000;
                design = cd / 1000;
                unit = 'mAh';
            }
        }
    }
    if (full == null || design == null || !(full > 0) || !(design > 0)) return null;
    const health = Math.min(100, (full / design) * 100);
    const cycles = readNumber(dir + '/cycle_count');
    return {
        health,
        wear: Math.max(0, 100 - health),
        full,
        design,
        unit,
        cycles: cycles != null && cycles > 0 ? cycles : null,
    };
}

export type BatteryTimeInfo = {
    label: string;
    value: string;
};

export function readBatteryTime(): BatteryTimeInfo {
    const dir = findBatteryDir();
    if (!dir) return { label: 'Time Left on Charge', value: '-' };
    const status = readText(dir + '/status');
    if (status === 'Full') return { label: 'Status', value: 'Fully charged' };
    if (status !== 'Discharging' && status !== 'Charging') {
        let onAC = status === 'Not charging';
        if (!onAC) {
            try {
                const base = '/sys/class/power_supply';
                const d = GLib.Dir.open(base, 0);
                let name: string | null;
                while ((name = d.read_name()) !== null) {
                    const p = base + '/' + name;
                    const type = readText(p + '/type');
                    if ((type === 'Mains' || type === 'USB') && readNumber(p + '/online') === 1)
                        onAC = true;
                }
                d.close();
            } catch (_e) {}
        }
        return onAC
            ? { label: 'Status', value: 'On AC power' }
            : { label: 'Time Left on Charge', value: 'Calculating…' };
    }

    let hours: number | null = null;
    for (const [nowKey, fullKey, rateKey] of [
        ['energy_now', 'energy_full', 'power_now'],
        ['charge_now', 'charge_full', 'current_now'],
    ]) {
        const now = readNumber(dir + '/' + nowKey);
        const rateValue = readNumber(dir + '/' + rateKey);
        const rate = rateValue != null ? Math.abs(rateValue) : 0;
        if (now == null || now < 0 || !(rate > 0)) continue;
        let amount: number | null = now;
        if (status === 'Charging') {
            const full = readNumber(dir + '/' + fullKey);
            amount = full != null && full > 0 ? full - now : null;
        }
        if (amount != null && amount > 0) {
            hours = amount / rate;
            break;
        }
    }

    if (hours == null || !Number.isFinite(hours)) {
        return status === 'Charging'
            ? { label: 'Status', value: 'Charging' }
            : { label: 'Time Left on Charge', value: 'Calculating…' };
    }
    const minutes = Math.max(1, Math.round(hours * 60));
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const value = h > 0 ? (m > 0 ? h + 'h ' + m + 'm' : h + 'h') : m + 'm';
    return {
        label: status === 'Charging' ? 'Time to Full' : 'Time Left on Charge',
        value,
    };
}
