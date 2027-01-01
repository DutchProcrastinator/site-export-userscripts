// ==UserScript==
// @name         Fanatical Export
// @namespace    https://github.com/DutchProcrastinator/fanatical-export
// @version      0.1.1
// @description  Export your Fanatical order history from a date range to JSON
// @author       DutchProcrastinator
// @icon         https://www.google.com/s2/favicons?sz=64&domain=fanatical.com
// @match        https://www.fanatical.com/*
// @grant        none
// @noframes
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/DutchProcrastinator/site-export-userscripts/tree/main/fanatical-export
// @supportURL   https://github.com/DutchProcrastinator/site-export-userscripts/issues
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/fanatical-export/fanatical-export.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/fanatical-export/fanatical-export.user.js
// ==/UserScript==

(function () {
    'use strict';

    // Matches /orders and /en/orders, not single order pages.
    const PAGE_PATTERN = /^(\/[a-z]{2}(-[a-z]+)?)?\/orders\/?$/;
    const DELAY_MS = 1100; // the site allows itself 60 requests a minute
    const MAX_RETRIES = 5;
    const STORAGE_KEY = 'fanatical-export-range';
    const PANEL_ID = 'fe-panel';

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // ---------- API ----------

    /** What the site keeps in localStorage under `bs<name>`. */
    function stored(name) {
        try {
            return JSON.parse(localStorage.getItem(`bs${name}`)) || {};
        } catch {
            return {};
        }
    }

    // The same endpoints and headers the site's own order pages use.
    async function api(path) {
        const { token } = stored('auth');
        if (!token) throw new Error('You are not logged in.');
        const headers = { Accept: 'application/json', Authorization: token };
        const anonid = stored('anonymous').id;
        if (anonid) headers.anonid = anonid;

        for (let attempt = 0; ; attempt++) {
            const response = await fetch(`/api${path}`, { headers, credentials: 'same-origin' });
            if (response.ok) return response.json();
            if (response.status === 401) throw new Error('Your login has expired. Log in again.');
            const temporary = response.status === 429 || response.status >= 500;
            if (!temporary || attempt >= MAX_RETRIES) {
                throw new Error(`Fanatical answered ${response.status}.`);
            }
            await sleep(5000 * 2 ** attempt);
        }
    }

    // ---------- converting ----------
    // Only the fields listed here are exported, so keys and personal data stay out.

    const str = (value) => (typeof value === 'string' && value ? value : undefined);

    function localDate(iso) {
        const d = new Date(iso);
        const two = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    }

    function convertItem(item) {
        const result = { name: str(item.name), type: str(item.type) };
        const drm = Object.keys(item.drm || {})
            .filter((key) => item.drm[key] && key !== 'redeem' && key !== 'voucher');
        if (drm.length) result.drm = drm;
        if (item.isFreeProduct) result.bonus = true;
        if (str(item.bundleName)) result.bundle = item.bundleName;
        // A bundle holds tiers, and each tier holds games.
        const contents = (item.bundles || []).flatMap((tier) => tier.games || []).map(convertItem);
        if (contents.length) result.contents = contents;
        return result;
    }

    function convertOrder(order) {
        const paid = order.payment?.total;
        const currency = str(order.loc?.currency_alphabetic_code);
        const redeemCode = order.payment?.status === 'REDEEM_CODE';
        const result = {
            date: localDate(order.date),
            createdAt: order.date,
            orderNumber: order._id,
            url: `${location.origin}${location.pathname.replace(/\/$/, '')}/${order._id}`,
            status: str(order.status),
            paymentStatus: str(order.payment?.status),
            total: typeof paid === 'number' && currency && !redeemCode && !order.isGiftRecipient
                ? { amount: paid / 100, currency } : null,
            items: (order.items || []).map(convertItem),
        };
        if (redeemCode) result.redeemCode = true;
        if (order.isGiftSender) result.giftSent = true;
        if (order.isGiftRecipient) result.giftReceived = true;
        return result;
    }

    // ---------- collecting ----------

    async function collectOrders(from, to, progress) {
        progress('Reading your order list…');
        const list = await api('/user/orders');
        if (!Array.isArray(list)) throw new Error('Fanatical sent an unexpected order list.');

        const wanted = list.filter((order) => {
            const date = localDate(order.date);
            return date >= from && date <= to;
        }).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

        const orders = [];
        for (const [index, summary] of wanted.entries()) {
            await sleep(DELAY_MS);
            progress(`Reading order ${index + 1} of ${wanted.length}…`);
            const detail = await api(`/user/orders/${encodeURIComponent(summary._id)}`);
            // The list is the fallback for anything the order itself leaves out.
            orders.push(convertOrder({ ...summary, ...detail }));
        }
        return orders;
    }

    function download(data, filename) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }

    // ---------- panel ----------

    function savedRange() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
        } catch {
            return {};
        }
    }

    function buildPanel() {
        const panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.innerHTML = `
            <style>
                #${PANEL_ID} { position: fixed; left: 16px; bottom: 16px; z-index: 9999; width: 250px; padding: 12px;
                    background: #212121; color: #eee; border: 1px solid #515151; border-radius: 8px;
                    font: 13px/1.4 sans-serif; box-shadow: 0 4px 16px #0008; }
                #${PANEL_ID} label { display: flex; justify-content: space-between; align-items: center; margin: 6px 0 0; }
                #${PANEL_ID} input { background: #0d0d0d; color: inherit; border: 1px solid #515151; border-radius: 4px;
                    padding: 2px 6px; color-scheme: dark; }
                #${PANEL_ID} button { width: 100%; margin-top: 10px; padding: 6px; border: 0; border-radius: 4px;
                    background: #ff9800; color: #000; cursor: pointer; }
                #${PANEL_ID} button:disabled { opacity: 0.5; cursor: wait; }
                #${PANEL_ID} p { margin: 8px 0 0; }
                #${PANEL_ID} p:empty { display: none; }
            </style>
            <strong>Export order history</strong>
            <label>From <input type="date" name="from"></label>
            <label>To <input type="date" name="to"></label>
            <button type="button" name="start">Export</button>
            <p role="status"></p>`;

        const field = (name) => panel.querySelector(`[name=${name}]`);
        const status = panel.querySelector('[role=status]');
        const today = localDate(new Date().toISOString());
        const saved = savedRange();
        field('from').value = saved.from || `${Number(today.slice(0, 4)) - 1}-01-01`;
        field('to').value = saved.to || today;

        field('start').addEventListener('click', async () => {
            const from = field('from').value;
            const to = field('to').value;
            if (!from || !to || from > to) {
                status.textContent = 'Pick a start date that is not after the end date.';
                return;
            }
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ from, to }));
            field('start').disabled = true;
            try {
                const orders = await collectOrders(from, to, (text) => { status.textContent = text; });
                const data = { exportedAt: new Date().toISOString(), range: { from, to }, orders };
                download(data, `fanatical-orders-${from}-to-${to}.json`);
                status.textContent = `Done: ${orders.length} orders.`;
            } catch (error) {
                console.error('[fanatical-export]', error);
                status.textContent = `Export failed: ${error.message}`;
            } finally {
                field('start').disabled = false;
            }
        });
        return panel;
    }

    // The site switches pages without reloading, so keep checking where we are.
    let panel = null;
    function syncPanel() {
        if (!PAGE_PATTERN.test(location.pathname)) {
            panel?.remove();
            return;
        }
        panel = panel || buildPanel();
        if (!panel.isConnected) document.body.append(panel);
    }

    syncPanel();
    setInterval(syncPanel, 500);
})();
