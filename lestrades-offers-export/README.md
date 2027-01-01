# lestrades-offers-export

A Tampermonkey userscript that exports your trade offers on [Lestrade's](https://lestrades.com/) from a date range (for example all of last year) to CSV or JSON, including the games on both sides of each offer.

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. **[Click here to install the script](https://raw.githubusercontent.com/DutchProcrastinator/site-export-userscripts/main/lestrades-offers-export/lestrades-offers-export.user.js)** and confirm in Tampermonkey.
3. Open your offers page on Lestrade's (the **Offers** tab).

Updates are installed automatically by Tampermonkey.

## Usage

Pick the dates at the top of the offers page and click **Export**. The range starts out as the previous calendar year.

- **Completed only**: turn off to include declined, canceled, countered and expired offers.
- **Include games**: opens each offer in the range, one at a time, to read the games and values. A large range takes a few minutes; keep the tab open. Turn it off for a quick list.

Offers are filtered on the "Updated" date shown by Lestrade's.

## Columns

| Column | Meaning |
|---|---|
| `date`, `offer`, `url`, `status` | When the offer was last updated, its number, link and status |
| `direction`, `partner` | Sent or received, and the other trader |
| `ratio`, `balance`, `currency` | As shown in the history; a negative balance is "spent", a positive one "earned" |
| `you_gave`, `you_got` | Games on each side, separated by `\|` |
| `gave_value_then`, `got_value_then` | Value of each side at the time of the offer |
| `gave_value_now`, `got_value_now` | Current market value of each side |
| `error` | Filled when an offer could not be read |

JSON also has the Steam app ID, GG.deals value and Steam price of every game.

## Privacy

Everything happens in your browser; the only requests go to Lestrade's itself. Comments are never read into the export, so game keys posted in them stay out of the file. Your own username is not included either.

## License

GPL-3.0-or-later
