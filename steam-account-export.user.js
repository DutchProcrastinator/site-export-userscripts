// ==UserScript==
// @name         Steam Account Export
// @namespace    https://github.com/DutchProcrastinator/steam-account-export
// @version      1.0.0
// @description  Export your Steam licenses and purchases from a date range to JSON
// @author       DutchProcrastinator
// @match        https://store.steampowered.com/account/licenses*
// @match        https://store.steampowered.com/account/history*
// @grant        none
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/DutchProcrastinator/steam-account-export
// @supportURL   https://github.com/DutchProcrastinator/steam-account-export/issues
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/steam-account-export/main/steam-account-export.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/steam-account-export/main/steam-account-export.user.js
// ==/UserScript==

(function () {
    'use strict';

    const DELAY_MS = 600;
    const MAX_RETRIES = 6;
    const STORAGE_KEY = 'steam-account-export-range';
    const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

    // ---------- parsing ----------

    const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
    const textOf = (root, selector) => clean(root.querySelector(selector)?.textContent);
    // Steam double-escapes ampersands in some item names.
    const itemName = (text) => clean(text).replace(/&amp;/g, '&');

    /** "31 Dec, 2026" or "Dec 31, 2026" -> "2026-12-31" */
    function parseDate(text) {
        const s = clean(text);
        let m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]*,? (\d{4})$/);
        let day, month, year;
        if (m) [, day, month, year] = m;
        else if ((m = s.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})$/))) [, month, day, year] = m;
        const index = m ? MONTHS.indexOf(month.toLowerCase()) : -1;
        if (index < 0) {
            throw new Error(`Cannot read date "${s}". Set the Steam store language to English and try again.`);
        }
        return `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
    }

    /** "1.234,56€", "21,--€", "$1,234.56" -> number, or null */
    function parseAmount(text) {
        let s = clean(text).replace(/--/g, '00').replace(/[^\d.,-]/g, '').replace(/[.,]+$/, '');
        if (!/\d/.test(s)) return null;
        const decimals = s.match(/[.,](\d{1,2})$/);
        const whole = (decimals ? s.slice(0, decimals.index) : s).replace(/[.,]/g, '');
        const value = Number(decimals ? `${whole}.${decimals[1]}` : whole);
        return Number.isFinite(value) ? value : null;
    }

    const money = (text) => (clean(text) ? { text: clean(text), amount: parseAmount(text) } : null);

    function parseLicenseRow(row) {
        const [dateCell, itemCell, methodCell] = row.cells;
        const item = itemCell.cloneNode(true);
        const remove = item.querySelector('.free_license_remove_link');
        const packageId = remove?.innerHTML.match(/RemoveFreeLicense\(\s*(\d+)/)?.[1];
        remove?.remove();
        const license = {
            date: parseDate(dateCell.textContent),
            name: itemName(item.textContent),
            method: clean(methodCell.textContent),
        };
        if (packageId) license.packageId = Number(packageId);
        return license;
    }

    function parseLicensePage(doc) {
        const table = doc.querySelector('table.account_table');
        if (!table) throw new Error('License table not found. Are you still logged in?');
        return {
            rows: [...table.rows].filter((r) => r.querySelector('td.license_date_col')).map(parseLicenseRow),
            next: doc.querySelector('a.license_paginator_next')?.getAttribute('href') || null,
        };
    }

    /** Returns null for rows that are not a purchase (market sales, refunds). */
    function parseHistoryRow(row) {
        const typeCell = row.querySelector('.wht_type');
        const totalCell = row.querySelector('.wht_total');
        if (!typeCell || !totalCell) return null;

        const type = textOf(typeCell, 'div:not(.wth_payment)');
        const market = /market transaction/i.test(type);
        // On market rows Steam marks money received with a "Credit" label.
        if (market && /credit/i.test(textOf(totalCell, '.wth_payment'))) return null;
        if (/refund/i.test(type)) return null;

        const itemsCell = row.querySelector('.wht_items');
        let items = [...itemsCell.children]
            .filter((el) => el.tagName === 'DIV' && !el.classList.contains('wth_payment'))
            .map((el) => itemName(el.textContent))
            .filter(Boolean);
        if (!items.length) items = [itemName(itemsCell.textContent)];

        const totalDiv = totalCell.querySelector(':scope > div:not(.wth_payment)');
        const purchase = {
            date: parseDate(textOf(row, '.wht_date')),
            type,
            items,
            payment: [...typeCell.querySelectorAll('.wth_payment')].map((el) => clean(el.textContent)).filter(Boolean),
            total: money((totalDiv || totalCell).textContent),
        };

        const original = money(textOf(row, '.wht_original_price'));
        if (original) {
            purchase.originalPrice = original;
            purchase.discountedPrice = money(textOf(row, '.wht_discounted_price'));
            purchase.discount = textOf(row, '.wht_discount_pct');
        }

        const gift = itemsCell.querySelector('.wth_payment');
        if (gift) purchase.giftRecipient = clean(gift.querySelector('a')?.textContent || gift.textContent);

        const transactionId = row.getAttribute('onclick')?.match(/transid=(\d+)/)?.[1];
        if (transactionId) purchase.transactionId = transactionId;
        if (row.querySelector('.wht_refunded')) purchase.refunded = true;
        return purchase;
    }

    /** All rows in a history page or AJAX fragment, including the ones that get skipped. */
    function parseHistoryRows(root) {
        return [...root.querySelectorAll('tr.wallet_table_row')].map((row) => ({
            date: parseDate(textOf(row, '.wht_date')),
            purchase: parseHistoryRow(row),
        }));
    }

    // ---------- fetching ----------

    const sleep = (ms, signal) => new Promise((resolve, reject) => {
        signal.throwIfAborted();
        const onAbort = () => {
            clearTimeout(timer);
            reject(signal.reason);
        };
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', onAbort);
            resolve();
        }, ms);
        signal.addEventListener('abort', onAbort, { once: true });
    });

    async function request(url, options, signal, status) {
        for (let attempt = 0; ; attempt++) {
            let problem;
            try {
                const response = await fetch(url, { ...options, signal, credentials: 'same-origin' });
                if (response.ok) return response;
                problem = `HTTP ${response.status}`;
                if (response.status < 500 && response.status !== 429) {
                    throw Object.assign(new Error(problem), { fatal: true });
                }
            } catch (error) {
                if (signal.aborted || error.fatal) throw error;
                problem = problem || error.message;
            }
            if (attempt >= MAX_RETRIES) throw new Error(`Steam keeps failing (${problem}).`);
            const wait = 5000 * 2 ** attempt;
            status(`${problem}, retrying in ${wait / 1000}s…`);
            await sleep(wait, signal);
        }
    }

    const toDocument = (html) => new DOMParser().parseFromString(html, 'text/html');

    // Steam lists both pages newest first, so we can stop once a whole page is older than the range.
    const isPastRange = (rows, from) => rows.length > 0 && rows.every((r) => r.date < from);
    const inRange = (date, { from, to }) => date >= from && date <= to;

    async function fetchLicenses(range, signal, status) {
        const base = new URL('/account/licenses/', location.origin);
        const licenses = [];
        let url = base.href;
        while (url) {
            const response = await request(url, {}, signal, status);
            const { rows, next } = parseLicensePage(toDocument(await response.text()));
            licenses.push(...rows.filter((r) => inRange(r.date, range)));
            status(`Licenses: ${licenses.length} found, reading ${rows.at(-1)?.date ?? '…'}`);
            if (isPastRange(rows, range.from)) break;
            url = next ? new URL(next, base).href : null;
            if (url) await sleep(DELAY_MS, signal);
        }
        return licenses;
    }

    async function fetchPurchases(range, signal, status) {
        const response = await request('/account/history/', {}, signal, status);
        const html = await response.text();
        const doc = toDocument(html);
        if (!doc.querySelector('.wallet_history_table')) {
            throw new Error('Purchase history not found. Are you still logged in?');
        }
        const sessionId = html.match(/g_sessionID\s*=\s*"([^"]+)"/)?.[1];
        let cursor = JSON.parse(html.match(/g_historyCursor\s*=\s*(\{.*?\}|null)\s*;/)?.[1] ?? 'null');
        let rows = parseHistoryRows(doc);
        const purchases = [];

        for (;;) {
            purchases.push(...rows.filter((r) => r.purchase && inRange(r.date, range)).map((r) => r.purchase));
            status(`Purchases: ${purchases.length} found, reading ${rows.at(-1)?.date ?? '…'}`);
            if (!cursor || isPastRange(rows, range.from)) break;
            if (!sessionId) throw new Error('Session id not found on the history page.');

            await sleep(DELAY_MS, signal);
            const body = new URLSearchParams({ sessionid: sessionId });
            for (const [key, value] of Object.entries(cursor)) body.append(`cursor[${key}]`, value);
            const more = await request('/account/AjaxLoadMoreHistory/', { method: 'POST', body }, signal, status);
            const data = await more.json();
            const table = toDocument(`<table><tbody>${data.html || ''}</tbody></table>`);
            rows = parseHistoryRows(table);
            cursor = data.cursor || null;
        }
        return purchases;
    }

    // ---------- UI ----------

    function download(filename, data) {
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        const link = Object.assign(document.createElement('a'), { href: url, download: filename });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    function defaultRange() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (saved?.from && saved?.to) return saved;
        } catch { /* ignore broken storage */ }
        const now = new Date();
        // In January the year you want is usually the one that just ended.
        const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
        return { from: `${year}-01-01`, to: `${year}-12-31` };
    }

    function buildPanel() {
        const host = document.querySelector('#main_content');
        if (!host) return;

        const panel = document.createElement('div');
        panel.id = 'sae-panel';
        panel.innerHTML = `
            <style>
                #sae-panel { display: flex; flex-wrap: wrap; align-items: center; gap: 12px;
                    margin: 0 0 16px; padding: 12px; background: rgba(0,0,0,.3); color: #c6d4df; }
                #sae-panel input[type=date] { background: #316282; color: #fff; border: 0; padding: 4px; color-scheme: dark; }
                #sae-panel button { background: #67c1f5; color: #0e1c2b; border: 0; padding: 6px 14px; cursor: pointer; }
                #sae-panel button:disabled { opacity: .5; cursor: default; }
            </style>
            <strong>Export to JSON</strong>
            <label>From <input type="date" name="from"></label>
            <label>To <input type="date" name="to"></label>
            <label><input type="checkbox" name="licenses" checked> Licenses</label>
            <label><input type="checkbox" name="purchases" checked> Purchases</label>
            <button type="button" name="start">Export</button>
            <button type="button" name="cancel" hidden>Cancel</button>
            <span role="status"></span>`;
        host.prepend(panel);

        const field = (name) => panel.querySelector(`[name="${name}"]`);
        const status = (text) => { panel.querySelector('[role="status"]').textContent = text; };
        const range = defaultRange();
        field('from').value = range.from;
        field('to').value = range.to;

        let controller;
        field('cancel').addEventListener('click', () => controller?.abort());
        field('start').addEventListener('click', async () => {
            const selected = { from: field('from').value, to: field('to').value };
            const wantLicenses = field('licenses').checked;
            const wantPurchases = field('purchases').checked;
            if (!selected.from || !selected.to || selected.from > selected.to) return status('Pick a valid date range.');
            if (!wantLicenses && !wantPurchases) return status('Select licenses, purchases or both.');
            localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));

            controller = new AbortController();
            const { signal } = controller;
            field('start').disabled = true;
            field('cancel').hidden = false;
            try {
                const result = { exportedAt: new Date().toISOString(), range: selected };
                if (wantLicenses) result.licenses = await fetchLicenses(selected, signal, status);
                if (wantPurchases) result.purchases = await fetchPurchases(selected, signal, status);
                download(`steam-export_${selected.from}_${selected.to}.json`, result);
                const counts = ['licenses', 'purchases'].filter((k) => result[k]).map((k) => `${result[k].length} ${k}`);
                status(`Done: ${counts.join(', ')}.`);
            } catch (error) {
                status(signal.aborted ? 'Cancelled.' : `Failed: ${error.message}`);
                if (!signal.aborted) console.error('[steam-account-export]', error);
            } finally {
                field('start').disabled = false;
                field('cancel').hidden = true;
            }
        });
    }

    buildPanel();
})();
