// ==UserScript==
// @name         Humble Bundle Export
// @namespace    https://github.com/DutchProcrastinator/humble-bundle-export
// @version      0.2.1
// @description  Export your Humble Bundle order history from a date range to JSON
// @author       DutchProcrastinator
// @icon         https://www.google.com/s2/favicons?sz=64&domain=humblebundle.com
// @match        https://www.humblebundle.com/*
// @grant        none
// @noframes
// @license      GPL-3.0-or-later
// @homepageURL  https://github.com/DutchProcrastinator/site-export-userscripts/tree/main/humble-bundle-export
// @supportURL   https://github.com/DutchProcrastinator/site-export-userscripts/issues
// @updateURL    https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/humble-bundle-export/humble-bundle-export.user.js
// @downloadURL  https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/humble-bundle-export/humble-bundle-export.user.js
// ==/UserScript==

(function () {
    'use strict';

    const PAGE_PATH = '/home/purchases';
    const DELAY_MS = 800;
    const MAX_RETRIES = 5;
    const MAX_PAGES = 1000;
    const STORAGE_KEY = 'humble-bundle-export-range';
    const PANEL_ID = 'hbe-panel';

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // ---------- reading a page ----------

    async function fetchPage(page) {
        for (let attempt = 0; ; attempt++) {
            const response = await fetch(`${PAGE_PATH}?page=${page}`, { credentials: 'same-origin' });
            if (response.ok) return response.text();
            const temporary = response.status === 429 || response.status >= 500;
            if (!temporary || attempt >= MAX_RETRIES) {
                throw new Error(`Humble answered ${response.status} for page ${page}.`);
            }
            await sleep(2000 * 2 ** attempt);
        }
    }

    // The page carries its data as pieces of one long string:
    // <script>self.__next_f.push([1,"..."])</script>
    function flightText(doc) {
        let text = '';
        for (const script of doc.querySelectorAll('script')) {
            const match = script.textContent.match(/^\s*self\.__next_f\.push\((\[[\s\S]*\])\)\s*;?\s*$/);
            if (!match) continue;
            const [type, chunk] = JSON.parse(match[1]);
            if (type === 1) text += chunk;
        }
        return text;
    }

    /** The JSON object that starts at `start`. */
    function objectAt(text, start) {
        let depth = 0;
        let inString = false;
        for (let i = start; i < text.length; i++) {
            const char = text[i];
            if (inString) {
                if (char === '\\') i++;
                else if (char === '"') inString = false;
            } else if (char === '"') inString = true;
            else if (char === '{') depth++;
            else if (char === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
        }
        throw new Error('The order data on the page is cut off.');
    }

    function readPage(html, page) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const text = flightText(doc);
        const marker = '"data":{"results":[';
        const at = text.indexOf(marker);
        if (at < 0) {
            throw new Error('No order data found. Check that you are logged in; if you are, Humble changed the page.');
        }
        const data = objectAt(text, at + '"data":'.length);
        if (data.pagination?.page !== page || !Number.isInteger(data.pagination.totalPages)) {
            throw new Error(`Asked for page ${page}, but Humble sent something else.`);
        }
        const migrating = [...doc.querySelectorAll('h2')]
            .some((h) => h.textContent.includes('older order history is still on its way'));
        return { orders: data.results, totalPages: data.pagination.totalPages, migrating };
    }

    // ---------- converting an order ----------

    // In this data format a leading "$" is doubled; a single one points elsewhere.
    function str(value) {
        if (typeof value !== 'string') return value;
        if (value === '$undefined') return undefined;
        if (value.startsWith('$$')) return value.slice(1);
        if (value.startsWith('$')) {
            throw new Error('Humble changed how the order data is stored (unexpected reference).');
        }
        return value;
    }

    const localized = (value) => str(typeof value === 'object' && value ? value.en ?? Object.values(value)[0] : value);

    function money(value) {
        if (!value) return null;
        const digits = value.fractionDigits ?? 2;
        return { amount: Number((value.centAmount / 10 ** digits).toFixed(digits)), currency: value.currencyCode };
    }

    /** ISO timestamp -> "YYYY-MM-DD" in the browser's time zone, as the site shows it. */
    function localDate(iso) {
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) throw new Error(`Cannot read order date "${iso}".`);
        const two = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
    }

    function convertItems(lineItems) {
        const parentSku = (line) => line.custom?.fields?.coreSku;
        const skus = new Set(lineItems.filter((line) => !parentSku(line)).map((line) => line.variant?.sku));
        // A line is listed on its own unless the bundle it belongs to is in the order.
        const isContent = (line) => skus.has(parentSku(line));
        return lineItems.filter((line) => !isContent(line)).map((line) => {
            const item = {
                name: localized(line.name),
                quantity: line.quantity,
                price: money(line.totalPrice),
            };
            const category = str(line.custom?.fields?.productCategory);
            if (category) item.category = category;
            const contents = lineItems
                .filter((child) => isContent(child) && parentSku(child) === line.variant?.sku)
                .map((child) => localized(child.name));
            if (contents.length) item.contents = contents;
            return item;
        });
    }

    // Orders copied from Humble's old site have the day of copying as createdAt.
    const purchasedAt = (order) => str(order.completedAt)
        || str(order.custom?.fields?.legacyCreatedAt)
        || order.createdAt;

    // Only the fields listed here are exported: the raw order also holds your
    // name, address, email and IP address.
    function convertOrder(order) {
        const extra = (prefix) => {
            const lines = (order.customLineItems || []).filter((line) => str(line.key || line.slug)?.startsWith(prefix));
            if (!lines.length) return null;
            const first = lines[0].totalPrice;
            return money({ ...first, centAmount: lines.reduce((sum, line) => sum + line.totalPrice.centAmount, 0) });
        };
        const time = purchasedAt(order);
        const result = {
            date: localDate(time),
            createdAt: new Date(time).toISOString(),
            orderNumber: str(order.orderNumber),
            url: `${location.origin}${PAGE_PATH}/${order.id}`,
            status: str(order.orderState),
            paymentStatus: str(order.paymentState) ?? null,
            total: money(order.totalPrice),
            tax: money(order.taxedPrice?.totalTax),
            charity: extra('charity-'),
            tip: extra('tip-'),
            paymentMethods: [...new Set((order.paymentInfo?.payments || [])
                .map((payment) => str(payment.obj?.paymentMethodInfo?.method))
                .filter(Boolean))],
            items: convertItems(order.lineItems || []),
        };
        if (order.returnInfo?.length) result.returned = true;
        return result;
    }

    // ---------- collecting ----------

    // The site lists orders by createdAt, which says nothing about the purchase
    // date of copied orders, so every page has to be read.
    async function collectOrders(from, to, progress) {
        const orders = new Map();
        let totalPages = 1;
        let migrating = false;
        let oldest = null;
        for (let page = 1; page <= totalPages && page <= MAX_PAGES; page++) {
            if (page > 1) await sleep(DELAY_MS);
            progress(`Reading page ${page}${page > 1 ? ` of ${totalPages}` : ''}, ${orders.size} orders in range…`);
            const data = readPage(await fetchPage(page), page);
            totalPages = data.totalPages;
            migrating = migrating || data.migrating;
            for (const order of data.orders) {
                const date = localDate(purchasedAt(order));
                if (!oldest || date < oldest) oldest = date;
                // Keyed by id: a new order during the export shifts one to the next page.
                if (date >= from && date <= to) orders.set(order.id, convertOrder(order));
            }
        }
        const sorted = [...orders.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return { orders: sorted, migrating, oldest };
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
                #${PANEL_ID} { position: fixed; right: 16px; bottom: 16px; z-index: 9999; width: 250px; padding: 12px;
                    background: #1e293b; color: #f8fafc; border: 1px solid #475569; border-radius: 8px;
                    font: 13px/1.4 sans-serif; box-shadow: 0 4px 16px #0008; }
                #${PANEL_ID} label { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
                #${PANEL_ID} input { background: #0f172a; color: inherit; border: 1px solid #475569; border-radius: 4px;
                    padding: 2px 6px; color-scheme: dark; }
                #${PANEL_ID} button { width: 100%; margin-top: 10px; padding: 6px; border: 0; border-radius: 4px;
                    background: #2563eb; color: #fff; cursor: pointer; }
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
                const { orders, migrating, oldest } = await collectOrders(from, to, (text) => { status.textContent = text; });
                const data = { exportedAt: new Date().toISOString(), range: { from, to }, oldestOrderOnSite: oldest, orders };
                if (migrating) data.olderHistoryStillMigrating = true;
                download(data, `humble-bundle-orders-${from}-to-${to}.json`);
                status.textContent = `Done: ${orders.length} orders.`
                    + (oldest && from < oldest ? ` The oldest order Humble shows is from ${oldest}.` : '')
                    + (migrating ? ' Humble is still moving older orders over, so some may be missing.' : '');
            } catch (error) {
                console.error('[humble-bundle-export]', error);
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
        const wanted = location.pathname.replace(/\/$/, '') === PAGE_PATH;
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
