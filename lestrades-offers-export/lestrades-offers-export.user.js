// ==UserScript==
// @name         Lestrade's - Offers export
// @namespace    https://github.com/DutchProcrastinator/lestrades-offers-export
// @version      1.0.1
// @description  Exports your Lestrade's trade offers from a date range to CSV or JSON, including the games on both sides
// @author       DutchProcrastinator
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/DutchProcrastinator/site-export-userscripts/tree/main/lestrades-offers-export
// @supportURL   https://github.com/DutchProcrastinator/site-export-userscripts/issues
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/lestrades-offers-export/lestrades-offers-export.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/lestrades-offers-export/lestrades-offers-export.user.js
// @match        https://lestrades.com/@*/offers/*
// @match        https://www.lestrades.com/@*/offers/*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
    'use strict';

    const DELAY_MS = 500;

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const number = (s) => {
        const m = String(s).match(/\d+(?:\.\d+)?/);
        return m ? Number(m[0]) : null;
    };
    // "/@SomeName/" -> "somename"
    const userSlug = (href) => ((href || '').match(/\/@([^/?]+)/) || [])[1]?.toLowerCase() || '';

    async function fetchDocument(url) {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return new DOMParser().parseFromString(await res.text(), 'text/html');
    }

    // One entry per row of the offer history. Comment rows are skipped on purpose:
    // they can contain game keys.
    function parseList(doc) {
        const offers = [];
        for (const row of doc.querySelectorAll('table.offers tr')) {
            const link = row.querySelector('td.status a[href^="/offer/"]');
            const time = row.querySelector('time[datetime]');
            if (!link || !time) continue;

            const cell = row.cells[1];
            const balance = text(cell.querySelector('.expiry')).match(/\(([^\d()]*)(\d+(?:\.\d+)?)([^\d()]*?)\s*(earned|spent)\)/);
            offers.push({
                id: Number(link.getAttribute('href').match(/\d+/)[0]),
                date: time.getAttribute('datetime'),
                status: text(link),
                direction: /^\s*From\b/.test(cell.textContent) ? 'received' : 'sent',
                partner: text(cell.querySelector('a[href^="/@"]')),
                ratio: number(text(cell.querySelector('.expiry b'))),
                balance: balance ? Number(balance[2]) * (balance[4] === 'spent' ? -1 : 1) : 0,
                currency: balance ? (balance[1] || balance[3]).trim() : '',
            });
        }
        return offers;
    }

    function parseItem(li) {
        const link = li.querySelector('.gdata strong a[href^="/game/"]');
        const price = (link?.dataset.pr || '').split(',');
        return {
            name: text(link || li.querySelector('.gdata strong') || li),
            appid: Number(link?.dataset.appid) || null,
            ggValue: price[0] ? Number(price[0]) / 100 : null,
            steamPrice: number(text(li.querySelector('.gdata .val'))),
        };
    }

    function parseSide(fieldset) {
        let items = [...fieldset.querySelectorAll('ul.tradable-items > li')];
        // On offers where only part of a list was picked, keep the picked items.
        const picked = items.filter((li) => li.querySelector('input[name^="sel_"]:checked'));
        if (picked.length) items = picked;
        return {
            items: items.map(parseItem),
            valueNow: number(text(fieldset.querySelector('.emv b, .emv2 b'))),
        };
    }

    // "you" is the account the offer history belongs to, so the export never needs its name.
    function parseOffer(doc, me) {
        const result = {};
        for (const fieldset of doc.querySelectorAll('fieldset.tradables')) {
            const owner = userSlug(fieldset.querySelector('legend a[href^="/@"]')?.getAttribute('href'));
            const key = owner === me ? 'gave' : 'got';
            const side = parseSide(fieldset);
            // The value at the time of the offer is printed just above the second list
            // and just above the "in exchange for" line.
            let el = fieldset.previousElementSibling?.matches('.quants') ? fieldset.previousElementSibling : fieldset.nextElementSibling;
            side.valueThen = el?.matches('.quants') ? number(text(el).split('~')[1] || '') : null;
            result[key] = side;
        }
        if (!result.gave || !result.got) throw new Error('could not read both sides');
        return result;
    }

    function toCsv(offers) {
        const names = (side) => (side ? side.items.map((i) => i.name).join(' | ') : '');
        const columns = [
            ['date', (o) => o.date],
            ['offer', (o) => o.id],
            ['url', (o) => location.origin + '/offer/' + o.id + '/'],
            ['status', (o) => o.status],
            ['direction', (o) => o.direction],
            ['partner', (o) => o.partner],
            ['ratio', (o) => o.ratio],
            ['balance', (o) => o.balance],
            ['currency', (o) => o.currency],
            ['you_gave', (o) => names(o.gave)],
            ['you_got', (o) => names(o.got)],
            ['gave_value_then', (o) => o.gave?.valueThen],
            ['got_value_then', (o) => o.got?.valueThen],
            ['gave_value_now', (o) => o.gave?.valueNow],
            ['got_value_now', (o) => o.got?.valueNow],
            ['error', (o) => o.error],
        ];
        const cell = (v) => {
            if (v === null || v === undefined) return '';
            let s = String(v);
            // Stop spreadsheets from running a game or user name as a formula.
            if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s;
            return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        const lines = [columns.map((c) => c[0]).join(',')];
        for (const o of offers) lines.push(columns.map((c) => cell(c[1](o))).join(','));
        return '\uFEFF' + lines.join('\r\n') + '\r\n';
    }

    function download(filename, content, type) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([content], { type }));
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }

    async function run(options, report) {
        const me = userSlug(location.pathname);
        const full = /[?&;]full\b/.test(location.search)
            ? document
            : await fetchDocument(location.pathname + '?full');

        // Dates are compared as written on the site (yyyy-mm-dd).
        const offers = parseList(full).filter((o) => {
            const day = o.date.slice(0, 10);
            return day >= options.from && day <= options.to && (!options.completedOnly || o.status === 'Completed');
        });
        if (!offers.length) {
            report('No offers in this range.');
            return;
        }

        let failed = 0;
        if (options.details) {
            for (const [i, offer] of offers.entries()) {
                report(`Reading offer ${i + 1} of ${offers.length}…`);
                try {
                    Object.assign(offer, parseOffer(await fetchDocument('/offer/' + offer.id + '/'), me));
                } catch (e) {
                    offer.error = e.message;
                    failed++;
                }
                if (i < offers.length - 1) await sleep(DELAY_MS);
            }
        }

        const filename = `lestrades-offers_${options.from}_${options.to}.${options.format}`;
        if (options.format === 'json') download(filename, JSON.stringify(offers, null, 2), 'application/json');
        else download(filename, toCsv(offers), 'text/csv;charset=utf-8');

        report(`Exported ${offers.length} offers.` + (failed ? ` ${failed} could not be read, see the "error" field.` : ''));
    }

    function buildPanel() {
        const main = document.querySelector('#main');
        if (!main) return;

        const year = new Date().getFullYear() - 1;
        const form = document.createElement('form');
        form.id = 'offers-export';
        form.style.cssText = 'display:flex;flex-wrap:wrap;gap:.5em 1em;justify-content:center;align-items:center;margin:.5em 0';
        form.innerHTML = `
            <label>From <input type="date" name="from" value="${year}-01-01" required></label>
            <label>To <input type="date" name="to" value="${year}-12-31" required></label>
            <label><input type="checkbox" name="completed" checked> Completed only</label>
            <label title="Opens every offer in the range, one at a time"><input type="checkbox" name="details" checked> Include games</label>
            <select name="format"><option value="csv">CSV</option><option value="json">JSON</option></select>
            <button type="submit" class="new">Export</button>
            <output></output>`;

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const button = form.querySelector('button');
            const output = form.querySelector('output');
            const report = (message) => { output.textContent = message; };
            const { from, to, completed, details, format } = form.elements;

            button.disabled = true;
            report('Reading offer history…');
            try {
                await run({
                    from: from.value,
                    to: to.value,
                    completedOnly: completed.checked,
                    details: details.checked,
                    format: format.value,
                }, report);
            } catch (e) {
                report('Export failed: ' + e.message);
            }
            button.disabled = false;
        });

        main.prepend(form);
    }

    buildPanel();
})();
