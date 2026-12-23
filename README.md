# Personal assistant, phone version

My day and my money on my phone: today's plan, appointments, budget and credit card payoff. It installs on
iPhone and Android from a link, works offline, and shares its data with my
[laptop app](https://github.com/Selenophile6323/personal-assistant) (Python and Streamlit).

**Built with:** JavaScript, HTML, CSS, Supabase (PostgreSQL). No framework and no build step.

| Today | Schedule | Budget | Debt payoff |
|---|---|---|---|
| ![Today](screenshots/today.png) | ![Schedule](screenshots/schedule.png) | ![Budget](screenshots/budget.png) | ![Debt](screenshots/debt.png) |

Without signing in, the app shows made-up sample data.

## Put it on your phone

- **iPhone:** open the link in Safari, tap Share, then Add to Home Screen, and keep "Open as Web App" on.
- **Android:** open the link in Chrome, tap the ⋮ menu, then Add to Home screen, then Install.

## How it's built

```
index.html, styles.css    the page and its look (light and dark)
js/app.js                 the starting point: draws the current page, handles taps
js/views/                 one file per page
js/planner.js             builds each day's plan
js/money.js               paydays, bills and the card payoff simulation
js/store.js               saves on the phone first, then syncs
js/cloud.js               sign-in, and sending and fetching changed rows
sw.js                     keeps a copy of the app's files so it opens offline
supabase/setup.sql        the database table and its privacy rules
tests/                    run with: npm test
```

- **Same rules as the laptop app.** The planner and money code is a port of my Python version, checked against
  it on 2,800 generated days and 500 generated payoff plans (totals agree within 3 cents, from rounding).
- **Offline first.** Every change is saved on the phone, marked as pending, and sent when there's a connection.
- **Private by design.** Row level security means the database itself only returns rows belonging to the
  signed-in user. The key in `js/config.js` is Supabase's public one, and gives no access without a login.
