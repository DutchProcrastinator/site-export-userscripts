// ==UserScript==
// @name         PlanetPlay Export
// @namespace    https://github.com/DutchProcrastinator/site-export-userscripts/planetplay-export
// @version      0.1.0
// @description  Export your PlanetPlay orders from a date range to JSON
// @author       DutchProcrastinator
// @icon         https://www.google.com/s2/favicons?sz=64&domain=planetplay.com
// @match        https://planetplay.com/*
// @grant        none
// @noframes
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/DutchProcrastinator/site-export-userscripts/tree/main/planetplay-export
// @supportURL   https://github.com/DutchProcrastinator/site-export-userscripts/issues
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/planetplay-export/planetplay-export.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/planetplay-export/planetplay-export.user.js
// ==/UserScript==

(function () {
    'use strict';

    // Matches /orders and /nl/orders, not single purchase pages.
    const PAGE_PATTERN = /^(\/[a-z]{2})?\/orders\/?$/;
    const API = 'https://prod-ecs-api.planetplay.com';
    const LIMIT = 150; // what the site's own order page asks for
    const STORAGE_KEY = 'planetplay-export-range';
    const PANEL_ID = 'ppe-panel';

    // ---------- API ----------

    function cookie(name) {
        const entry = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
        const value = entry ? decodeURIComponent(entry.slice(name.length + 1)) : '';
        return value === 'undefined' ? '' : value;
    }

    // The same request the site's own order page makes.
    async function fetchOrders() {
        const token = cookie('pp-token');
        const anonymous = cookie('anonymousUser');
        if (!token && !anonymous) throw new Error('You are not logged in.');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        if (anonymous) headers['anonymous-user'] = anonymous;

        const response = await fetch(`${API}/orders?size=${LIMIT}`, { headers });
        if (response.status === 401) throw new Error('Your login has expired. Reload the page or log in again.');
        if (!response.ok) throw new Error(`PlanetPlay answered ${response.status}.`);
        const list = await response.json();
        if (!Array.isArray(list)) throw new Error('PlanetPlay sent an unexpected order list.');
        return list;
    }

    // ---------- converting ----------
    // Only the fields listed here are exported, so keys and personal data stay out.

    const str = (value) => (typeof value === 'string' && value ? value : undefined);
    const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
    const positive = (value) => (num(value) > 0 ? value : undefined);

    function localDate(iso) {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        const two = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    }

    function convertItem(item, pageUrl) {
        const result = { name: str(item.title), type: str(item.assetType) };
        const platforms = [...new Set([...(item.playablePlatforms || []), item.platform].filter(str))];
        if (platforms.length) result.platforms = platforms;
        if (item.quantity > 1) result.quantity = item.quantity;
        // The same price the purchase page shows. Bundle contents have none of their own.
        const price = item.assetType === 'bundle' ? num(item.bundlePrice) : num(item.finalPrice || item.subtotal);
        if (price !== undefined && !item.isIncludedInBundlePrice) result.price = price;
        if (item.status === 'returned') result.refunded = true;
        else if (str(item.status) && item.status !== 'paid') result.status = item.status;
        if (item.gift) result.gift = true;
        if (pageUrl) result.url = `${pageUrl}?item=${encodeURIComponent(item.id)}`;
        const contents = (item.assets || []).map((asset) => convertItem(asset));
        if (contents.length) result.contents = contents;
        return result;
    }

    function orderDate(order) {
        return order.createdAt || order.items?.[0]?.orderItemInfo?.createdAt;
    }

    function convertOrder(order) {
        const createdAt = orderDate(order);
        const currency = str(order.currency);
        const country = location.pathname.match(/^\/[a-z]{2}(?=\/)/)?.[0] || '';
        const pageUrl = `${location.origin}${country}/purchase/${encodeURIComponent(order.id)}/`;
        const result = {
            date: localDate(createdAt),
            createdAt,
            id: order.id,
            orderNumber: String(order.id).slice(-6).toUpperCase(), // as the site shows it
            status: str(order.status),
            total: num(order.total) !== undefined && currency ? { amount: order.total, currency } : null,
        };
        const discounts = {
            bundle: positive(order.totalBundleDiscount),
            greenCoins: positive(order.greenCoinsDiscount),
            coupon: positive(order.coupon?.total),
            storeCredits: positive(order.appliedCashback),
        };
        if (Object.values(discounts).some(Boolean)) result.discounts = discounts;
        const taxes = (order.taxes || []).map((tax) => ({
            type: str(tax.taxType), rate: num(tax.rate), amount: num(tax.totalValue), included: Boolean(tax.inclusive),
        }));
        if (taxes.length) result.taxes = taxes;
        if (positive(order.cashbackToEarn?.total)) result.storeCreditsEarned = order.cashbackToEarn.total;
        if (positive(order.totalSavedTrees)) result.savedTrees = order.totalSavedTrees;
        result.items = (order.items || []).map((item) => convertItem(item.orderItemInfo || item, pageUrl));
        return result;
    }

    // ---------- collecting ----------

    async function collectOrders(from, to, progress) {
        progress('Reading your orders…');
        const list = await fetchOrders();
        const orders = list
            // The order page leaves out unfinished and failed checkouts too.
            .filter((order) => !order.status || order.status === 'paid' || order.status === 'refund')
            .filter((order) => {
                const date = localDate(orderDate(order));
                return date >= from && date <= to;
            })
            .sort((a, b) => Date.parse(orderDate(b)) - Date.parse(orderDate(a)))
            .map(convertOrder);
        return { orders, truncated: list.length >= LIMIT };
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
                    background: #171717; color: #eee; border: 1px solid #505050; border-radius: 8px;
                    font: 13px/1.4 sans-serif; box-shadow: 0 4px 16px #0008; }
                #${PANEL_ID} label { display: flex; justify-content: space-between; align-items: center; margin: 6px 0 0; }
                #${PANEL_ID} input { background: #0d0d0d; color: inherit; border: 1px solid #515151; border-radius: 4px;
                    padding: 2px 6px; color-scheme: dark; }
                #${PANEL_ID} button { width: 100%; margin-top: 10px; padding: 6px; border: 0; border-radius: 4px;
                    background: #00d282; color: #000; cursor: pointer; }
                #${PANEL_ID} button:disabled { opacity: 0.5; cursor: wait; }
                #${PANEL_ID} p { margin: 8px 0 0; }
                #${PANEL_ID} p:empty { display: none; }
            </style>
            <strong>Export orders</strong>
            <label>From <input type="date" name="from"></label>
            <label>To <input type="date" name="to"></label>
            <button type="button" name="start">Export</button>
            <p role="status"></p>`;

        const field = (name) => panel.querySelector(`[name=${name}]`);
        const status = panel.querySelector('[role=status]');
        const today = localDate(new Date().toISOString());
        const saved = savedRange();
        field('from').value = saved.from || '2000-01-01';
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
                const { orders, truncated } = await collectOrders(from, to, (text) => { status.textContent = text; });
                const data = { exportedAt: new Date().toISOString(), range: { from, to }, orders };
                if (truncated) data.truncated = true;
                download(data, `planetplay-orders-${from}-to-${to}.json`);
                status.textContent = `Done: ${orders.length} orders.`
                    + (truncated ? ` The site returned its maximum of ${LIMIT}, so older orders may be missing.` : '');
            } catch (error) {
                console.error('[planetplay-export]', error);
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
