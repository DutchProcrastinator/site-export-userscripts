# planetplay-export

Tampermonkey userscript that exports your PlanetPlay orders from a date range to a JSON file.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open [planetplay-export.user.js](https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/planetplay-export/planetplay-export.user.js) and confirm the installation.

## Use

1. Log in and open [My Orders](https://planetplay.com/nl/orders/).
2. Pick the date range in the panel at the bottom left and click **Export**.

The script makes the same single request as the order page, which holds at most 150 orders. If you have that many, the panel says so and the file has `"truncated": true`.

## Output

```json
{
  "exportedAt": "2027-01-01T12:00:00.000Z",
  "range": { "from": "2000-01-01", "to": "2027-01-01" },
  "orders": [
    {
      "date": "2026-12-30",
      "createdAt": "2026-12-30T12:00:00.000Z",
      "id": "000000000000000000000000",
      "orderNumber": "000000",
      "status": "paid",
      "total": { "amount": 4.99, "currency": "EUR" },
      "discounts": { "storeCredits": 0.5 },
      "taxes": [{ "type": "VAT", "rate": 0.21, "amount": 0.87, "included": true }],
      "savedTrees": 1,
      "items": [
        {
          "name": "Example Game",
          "type": "game",
          "platforms": ["Steam"],
          "price": 4.99,
          "url": "https://planetplay.com/nl/purchase/000000000000000000000000/?item=111111111111111111111111"
        }
      ]
    }
  ]
}
```

- Orders are the ones the site lists: paid and refunded, not unfinished checkouts.
- Amounts are in the order's currency. `date` is in your browser's time zone.
- A bundle has its games under `contents`.
- `quantity`, `refunded`, `status` and `gift` are added to items where they apply.

Game keys, gift card codes, gift recipients and personal data are not exported.

## Test

Run `python3 -m http.server 8766 --bind 127.0.0.1` in this folder and open <http://127.0.0.1:8766/test.html>. It runs the script against made-up data and shows `PASS` or `FAIL`.

## License

[GPL-3.0-or-later](../LICENSE)
