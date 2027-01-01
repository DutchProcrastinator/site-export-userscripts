# Decisions

- One panel on both pages, fetching with the logged-in session, so no clicking through pages.
- Market rows without the `Credit` label count as purchases, with it as market sales.
- History types that are not a purchase, market or refund row go to `other`, so nothing is dropped.
- `@grant none`: the history cursor and session id are read from the fetched page source.
