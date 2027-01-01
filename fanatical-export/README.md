# fanatical-export

Tampermonkey userscript that exports your Fanatical order history from a date range to a JSON file.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [fanatical-export.user.js](https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/fanatical-export/fanatical-export.user.js) and confirm the installation.

## Use

1. Log in and open your [order history](https://www.fanatical.com/en/orders).
2. Pick the date range in the panel at the bottom left and click **Export**.

The script reads the order list and then each order in the range, about one per second. Keep the tab open while it runs.

## Output

```json
{
  "exportedAt": "2027-01-01T12:00:00.000Z",
  "range": { "from": "2026-01-01", "to": "2026-12-31" },
  "orders": [
    {
      "date": "2026-12-30",
      "createdAt": "2026-12-30T12:00:00.000Z",
      "orderNumber": "000000000000000000000000",
      "url": "https://www.fanatical.com/en/orders/000000000000000000000000",
      "status": "COMPLETE",
      "paymentStatus": "COMPLETE",
      "total": { "amount": 4.99, "currency": "EUR" },
      "items": [
        {
          "name": "Example Bundle",
          "type": "bundle",
          "contents": [{ "name": "Example Game", "type": "game", "drm": ["steam"] }]
        }
      ]
    }
  ]
}
```

- `total` is what you paid. It is `null` for redeemed codes and received gifts.
- `date` is in your browser's time zone.
- `redeemCode`, `giftSent`, `giftReceived` and `bonus` are added where they apply.

Game keys and personal data are not exported.

## Test

Run `python3 -m http.server 8766 --bind 127.0.0.1` in this folder and open <http://127.0.0.1:8766/test.html>. It runs the script against made-up data and shows `PASS` or `FAIL`.

## License

[GPL-3.0-or-later](../LICENSE)
