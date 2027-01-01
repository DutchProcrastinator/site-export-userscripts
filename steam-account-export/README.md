# steam-account-export

Tampermonkey userscript that exports your Steam licenses, purchases, market sales and refunds from a date range to a JSON file.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [steam-account-export.user.js](https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/steam-account-export/steam-account-export.user.js) and confirm the installation.

## Use

1. Set the Steam store language to **English** (dates are read as English text).
2. Open your [licenses](https://store.steampowered.com/account/licenses/) or [purchase history](https://store.steampowered.com/account/history/) page.
3. Pick the date range, tick what you want, and click **Export**.

Both pages show the same panel and can export all lists, into one file.

Steam lists the newest entries first, 100 licenses per page, so the script has to read everything from today back to the start of your range. Large accounts take several minutes. Keep the tab open.

## What is in each list

| Option | JSON key | Contents |
| --- | --- | --- |
| Licenses | `licenses` | Everything on the licenses page |
| Purchases | `purchases` | Store, gift and in-game purchases, wallet top-ups, Community Market buys |
| Market sales | `marketSales` | Market rows Steam labels `Credit` (money received on balance) |
| Refunds | `refunds` | Refund rows |
| Other | `other` | Any history row of another type |

Steam groups market transactions per row, so one entry can cover several (`marketTransactions`). Purchases that Steam shows as refunded are marked `"refunded": true`.

History entries also carry `tax`, `shipping`, `walletChange` and `walletBalance` when Steam shows them.

## Output

```json
{
  "exportedAt": "2027-01-01T12:00:00.000Z",
  "range": { "from": "2026-01-01", "to": "2026-12-31" },
  "licenses": [
    { "date": "2026-12-31", "name": "Example DLC", "method": "Complimentary", "packageId": 123 }
  ],
  "purchases": [
    {
      "date": "2026-12-26",
      "type": "Purchase",
      "items": ["Example Game"],
      "payment": ["Card"],
      "total": { "text": "4,99€", "amount": 4.99 },
      "originalPrice": { "text": "19,99€", "amount": 19.99 },
      "discountedPrice": { "text": "4,99€", "amount": 4.99 },
      "discount": "-75%",
      "transactionId": "1000000000000000000"
    }
  ]
}
```

The script only talks to `store.steampowered.com`. The exported file is personal (gift recipients, transaction ids), so think before sharing it.

## Test

Run `python3 -m http.server 8765 --bind 127.0.0.1` in this folder and open <http://127.0.0.1:8765/test.html>. It runs the script against made-up pages and shows `PASS` or `FAIL`.

## License

[GPL-3.0-or-later](../LICENSE)
