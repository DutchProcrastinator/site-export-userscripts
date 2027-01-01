# humble-bundle-export

Tampermonkey userscript that exports your Humble Bundle order history from a date range to a JSON file.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [humble-bundle-export.user.js](https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/humble-bundle-export/humble-bundle-export.user.js) and confirm the installation.

## Use

1. Log in and open your [order history](https://www.humblebundle.com/home/purchases).
2. Pick the date range in the panel at the bottom right and click **Export**.

The script reads all history pages, because Humble does not list them by purchase date. Keep the tab open while it runs.

Humble is still moving orders from its old site over. If your start date is before the oldest order it shows, the script tells you.

## Output

```json
{
  "exportedAt": "2027-01-01T12:00:00.000Z",
  "range": { "from": "2026-01-01", "to": "2026-12-31" },
  "oldestOrderOnSite": "2026-03-27",
  "orders": [
    {
      "date": "2026-12-30",
      "createdAt": "2026-12-30T12:00:00.000Z",
      "orderNumber": "EXAMPLE",
      "url": "https://www.humblebundle.com/home/purchases/00000000-0000-0000-0000-000000000000",
      "status": "Complete",
      "paymentStatus": "Paid",
      "total": { "amount": 11, "currency": "EUR" },
      "tax": { "amount": 1.62, "currency": "EUR" },
      "charity": { "amount": 0.55, "currency": "EUR" },
      "tip": { "amount": 1.1, "currency": "EUR" },
      "paymentMethods": ["paypal"],
      "items": [
        {
          "name": "Example Bundle",
          "quantity": 1,
          "price": { "amount": 9.35, "currency": "EUR" },
          "category": "bundle",
          "contents": ["Example Game", "Another Game"]
        }
      ]
    }
  ]
}
```

- `total` is what you paid. An item's `price` leaves out the charity and tip parts.
- `date` is in your browser's time zone.
- `returned` is added to orders that have return information.
- `olderHistoryStillMigrating` is added while Humble says it is still moving older orders over.

Your name, address, email and IP address are not exported. Game keys are not exported either.

## Test

Run `python3 -m http.server 8766 --bind 127.0.0.1` in this folder and open <http://127.0.0.1:8766/test.html>. It runs the script against made-up pages and shows `PASS` or `FAIL`.

## License

[GPL-3.0-or-later](../LICENSE)
