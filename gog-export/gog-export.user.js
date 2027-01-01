// ==UserScript==
// @name         GOG Export
// @namespace    https://github.com/DutchProcrastinator/site-export-userscripts
// @version      0.1.0
// @description  Export your GOG order history from a date range to JSON
// @author       DutchProcrastinator
// @icon         https://www.google.com/s2/favicons?sz=64&domain=gog.com
// @match        https://www.gog.com/*
// @grant        none
// @noframes
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/DutchProcrastinator/site-export-userscripts/tree/main/gog-export
// @supportURL   https://github.com/DutchProcrastinator/site-export-userscripts/issues
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/gog-export/gog-export.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/gog-export/gog-export.user.js
// ==/UserScript==

(function () {
    'use strict';

    // With or without a language: /account/... and /en/account/...
    const PAGE_PATH = /^(\/[a-z]{2})?\/account\/settings\/orders\/?$/;
    const DATA_PATH = '/account/settings/orders/data';
    // The site hides refunded orders by default; ask for every kind.
    const FILTERS = ['completed', 'pending', 'canceled', 'redeemed', 'not_redeemed', 'in_progress'];
    const DELAY_MS = 800;
    const MAX_RETRIES = 5;
    const MAX_PAGES = 1000;
    const STORAGE_KEY = 'gog-export-range';
    const PANEL_ID = 'goge-panel';

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // ---------- reading a page ----------

    async function fetchPage(page) {
        const query = new URLSearchParams(FILTERS.map((name) => [name, '1']));
        query.set('page', page);
        for (let attempt = 0; ; attempt++) {
            const response = await fetch(`${DATA_PATH}?${query}`, {
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
            });
            if (response.ok) return readPage(await response.text());
            const temporary = response.status === 429 || response.status >= 500;
            if (!temporary || attempt >= MAX_RETRIES) {
                throw new Error(`GOG answered ${response.status} for page ${page}.`);
            }
            await sleep(2000 * 2 ** attempt);
        }
    }

    function readPage(text) {
        let data = null;
        try {
            data = JSON.parse(text);
        } catch {
            // A login page instead of data; reported below.
        }
        if (!Array.isArray(data?.orders) || !Number.isInteger(data.totalPages)) {
            throw new Error('No order data received. Check that you are logged in; if you are, GOG changed the site.');
        }
        return data;
    }

    // ---------- converting an order ----------

    /** "1,234.50" -> 1234.5 */
    function number(value) {
        const result = Number(String(value).replace(/,/g, ''));
        if (value === null || value === '' || Number.isNaN(result)) throw new Error(`Cannot read amount "${value}".`);
        return result;
    }

    const money = (value) => (value ? { amount: number(value.amount), currency: value.code } : null);

    /** Unix time in seconds -> Date */
    function orderTime(order) {
        const date = new Date(order.date * 1000);
        if (!order.date || Number.isNaN(date.getTime())) throw new Error(`Cannot read order date "${order.date}".`);
        return date;
    }

    /** "YYYY-MM-DD" in the browser's time zone, as the site shows it. */
    function localDate(date) {
        const two = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
    }

    function convertItem(product, orderCurrency) {
        const currency = product.cashValue?.code || orderCurrency;
        const item = {
            name: product.title,
            productId: product.id,
            price: { amount: number(product.price.amount), currency },
        };
        if (product.price.isDiscounted) item.basePrice = { amount: number(product.price.baseAmount), currency };
        if (product.walletValue && !product.walletValue.isZero) item.walletUsed = money(product.walletValue);
        if (product.status) item.status = product.status;
        if (product.isPreorder) item.preorder = true;
        if (product.isRefunded) item.refunded = true;
        if (product.refundDate) item.refundDate = product.refundDate;
        const extras = (product.extraContents || []).map((extra) => ({ name: extra.title, quantity: extra.quantity }));
        if (extras.length) item.extras = extras;
        return item;
    }

    // Only the fields listed here are exported, so gift codes, gift recipients
    // and other users' names never reach the file.
    function convertOrder(order) {
        const time = orderTime(order);
        const result = {
            date: localDate(time),
            createdAt: time.toISOString(),
            orderNumber: order.publicId,
            url: order.receiptLink ? new URL(order.receiptLink, location.origin).href : null,
            status: order.status,
            paymentMethod: order.paymentMethod ?? null,
            total: money(order.total),
            items: (order.products || []).map((product) => convertItem(product, order.total?.code)),
        };
        if (order.storeCreditUsed && !order.storeCreditUsed.isZero) result.walletUsed = money(order.storeCreditUsed);
        if (order.transactionalFee) result.processingFee = money(order.transactionalFee);
        if (order.giftRecipient) result.gift = 'sent';
        else if (order.giftSender) result.gift = 'received';
        if (order.distributor?.name) result.distributor = order.distributor.name;
        return result;
    }

    // ---------- collecting ----------

    async function collectOrders(from, to, progress) {
        const orders = new Map();
        let totalPages = 1;
        for (let page = 1; page <= totalPages && page <= MAX_PAGES; page++) {
            if (page > 1) await sleep(DELAY_MS);
            progress(`Reading page ${page}${page > 1 ? ` of ${totalPages}` : ''}, ${orders.size} orders in range…`);
            const data = await fetchPage(page);
            totalPages = data.totalPages;
            for (const order of data.orders) {
                const date = localDate(orderTime(order));
                // Keyed by id: a new order during the export shifts one to the next page.
                if (date >= from && date <= to) orders.set(order.publicId, convertOrder(order));
            }
        }
        return [...orders.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
                #${PANEL_ID} { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 250px; padding: 12px;
                    background: #1e293b; color: #f8fafc; border: 1px solid #475569; border-radius: 8px;
                    font: 13px/1.4 sans-serif; box-shadow: 0 4px 16px #0008; }
                #${PANEL_ID} label { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
                #${PANEL_ID} input { background: #0f172a; color: inherit; border: 1px solid #475569; border-radius: 4px;
                    padding: 2px 6px; font: inherit; color-scheme: dark; }
                #${PANEL_ID} button { width: 100%; margin-top: 10px; padding: 6px; border: 0; border-radius: 4px;
                    background: #2563eb; color: #fff; font: inherit; cursor: pointer; }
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
        const today = localDate(new Date());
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
                download(data, `gog-orders-${from}-to-${to}.json`);
                status.textContent = `Done: ${orders.length} orders.`;
            } catch (error) {
                console.error('[gog-export]', error);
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
        const wanted = PAGE_PATH.test(location.pathname);
        if (!wanted) {
            panel?.remove();
            return;
        }
        panel = panel || buildPanel();
        if (!panel.isConnected) document.body.append(panel);
    }

    syncPanel();
    setInterval(syncPanel, 500);
})();
