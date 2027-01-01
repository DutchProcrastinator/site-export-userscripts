# gog-export

Tampermonkey userscript that exports your GOG order history from a date range to a JSON file.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [gog-export.user.js](https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/gog-export/gog-export.user.js) and confirm the installation.

## Use

1. Log in and open your [order history](https://www.gog.com/en/account/settings/orders).
2. Pick the date range in the panel at the bottom right and click **Export**.

The script reads all history pages, including refunded, pending and gift orders, whatever the filter on the page is set to. Keep the tab open while it runs.

## Output

```json
{
  "exportedAt": "2027-01-01T12:00:00.000Z",
  "range": { "from": "2026-01-01", "to": "2026-12-31" },
  "orders": [
    {
      "date": "2026-12-30",
      "createdAt": "2026-12-30T12:00:00.000Z",
      "orderNumber": "000000000000",
      "url": "https://www.gog.com/en/email/preview/000000000000",
      "status": "purchase",
      "paymentMethod": "Credit Card",
      "total": { "amount": 3.49, "currency": "EUR" },
      "items": [
        {
          "name": "Example Game",
          "productId": "1000000000",
          "price": { "amount": 3.49, "currency": "EUR" },
          "basePrice": { "amount": 4.99, "currency": "EUR" }
        }
      ]
    }
  ]
}
```

- `date` is in your browser's time zone.
- `url` is the receipt.
- `basePrice` is added to discounted items.
- `gift` (`sent` or `received`) is added to gift orders.
- `walletUsed`, `processingFee`, `distributor`, `refunded`, `refundDate`, `preorder` and `extras` are added when they apply.

Gift codes, gift recipients and other users' names are not exported.

## Test

Run `python3 -m http.server 8767 --bind 127.0.0.1` in this folder and open <http://127.0.0.1:8767/test.html>. It runs the script against made-up data and shows `PASS` or `FAIL`.

## License

[GPL-3.0-or-later](../LICENSE)
