# Decisions

- Read the order data embedded in `/home/purchases?page=N`: it holds complete orders, so order pages are not fetched.
- Export a fixed list of fields, so personal data in the raw order never reaches the file.
- Same shape as the other export scripts: a panel with a date range, output as JSON.
- The purchase date is `completedAt`, then `legacyCreatedAt`, then `createdAt`. All pages are read: the site sorts by `createdAt`, so stopping early would miss orders.
