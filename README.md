# LocoDel

A food and medicine delivery website for local shops, built on SQL Server. It is a team project for the Databases I course (Milestone 3) at the German University in Cairo, done by Team 56. The database was given to us by the course, and our job was to build a web application on top of it where every action goes through the database's stored procedures, functions and views.

The site is really four apps in one: customers, shop owners (partners), riders and admins each get their own pages.

## What it does

**Customers** can search and browse shops by category and zone, add products to a cart, use vouchers at checkout, pay by card, and follow their order on a live map with an estimated arrival time. They can also cancel or reorder, save favourite shops and addresses, and rate the shop and the rider afterwards.

**Partners** manage their business details, products and promotions, see new orders as they come in, and check sales and feedback reports.

**Riders** switch online or offline, accept deliveries, confirm pickup and delivery, and look at their earnings and ratings.

**Admins** approve or suspend businesses, manage zones and delivery fees, issue vouchers, blacklist customers, and see platform health and reports (zones, daily revenue, top riders, best-selling products).

## How it works

- **Backend:** Node.js with Express, server-rendered pages written in EJS, and session-based login.
- **Database:** SQL Server, accessed with the `mssql` package. `db.js` has three small helpers (`proc()`, `query()`, `scalar()`) and all the business rules stay inside the course's procedures, so none of them are rewritten in the website.
- **Return codes:** every procedure returns a code, and `messages.js` turns each one into a message that says what went wrong and how to fix it. Customers never see raw SQL errors.
- **Our own SQL:** `Team_56.sql` adds a few read-only views and functions (prefixed `t56_`), such as product categories, nearby shops and the products inside an order. The course's script itself stays exactly as given.
- **Arrival time:** the estimate is the real average ride time of the zone, taken from `ZoneDeliveryPerformance`, plus the preparation time of the shop (see `lib/eta.js`).
- **Frontend:** plain CSS and JavaScript, Leaflet for the maps and Chart.js for the charts.

## Extra features beyond the requirements

- Live trip on the order page, where the rider moves along the route from the shop to the customer's door
- A "your food story" summary on the customer home page, and the product photo flying into the cart when you add something
- Kitchen tickets and a kitchen screen for shops, and a live wall and a PDF day report for admins
- An "ask the data" box for admins, plus a support chat in English and Arabic
- Arabic (right to left) and dark mode, both remembered between visits
- Voice commands, keyboard shortcuts and a guided tour
- Installable as an app from Chrome, with a tab bar on phones
- A 2 minute self-playing demo (press the Watch the demo button on the start page)

## Running it

You need Node.js 18 or newer (we used 22 LTS) and SQL Server (Express is enough).

1. Install the packages with `npm install`.
2. Start it with `npm start`, or double-click `start.bat` on Windows. It runs on http://localhost:5056.
3. On the first start, if no `LocalDeliveryMarketplace_...` database exists, the app creates it by running the course's SQL scripts from the `sql` folder, then `Team_56.sql`.

The app signs in to SQL Server with your Windows account and looks for the server and database by itself. If it can't find them, set `DB_SERVER`, `DB_NAME` and, for SQL logins, `DB_USER` and `DB_PASSWORD` as environment variables (or in `config.js`). `start-mac.command` runs SQL Server in Docker for Mac. `HOW_TO_RUN.txt` has the longer step-by-step version with troubleshooting.

Demo accounts come with the seed data, for example `ahmed.salem` (customer), `tarek.fouad` (partner), `ali.ibrahim` (rider) and `mona.hassan` (admin). The password format is `Pass@` followed by a number, and the full list is in `HOW_TO_RUN.txt`.

## Folder layout

```
app.js          server, sessions, error handling
db.js           SQL Server connection and the proc/query/scalar helpers
messages.js     return code to user message
Team_56.sql     our read-only helper views and functions
lib/            access rules, arrival-time estimate, support chat, helpers
routes/         auth, admin, partner, rider and customer routes
views/          EJS pages
public/         CSS, client JavaScript, fonts, images
sql/            the database scripts given by the course
```

## Credits

Shop photos come from Unsplash (Unsplash License). The 3D and scene icons are Microsoft Fluent Emoji (MIT). The maps use Leaflet and the fonts are Cairo, Bodoni Moda, Bricolage Grotesque and Plus Jakarta Sans. Their licenses are in the project folders.

## Team

Team 56, Databases I, German University in Cairo (Winter 2026): Jolie Abdelmasih, Youmna Mahmoud, Sarah Ibrahim, Youanna Boules and Layla Shaaban.
