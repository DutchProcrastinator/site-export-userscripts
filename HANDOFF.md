# Handoff

`fanatical-export.user.js` exports order history to JSON. `test.html` passes against made-up data.
Not yet run against a real account.

The API shape comes from the site's own scripts (`https://www.fanatical.com/static/js/`, order pages are in the `AccountArea` chunks):
`GET /api/user/orders`, `GET /api/user/orders/<id>`, header `Authorization` = `token` from `localStorage.bsauth`.
