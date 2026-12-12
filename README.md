# Glow Area: POS + WhatsApp Loyalty

One Node.js app:
- **Cashier screen** (`/cashier`): tap services, attach a customer by phone or WhatsApp check-in, take cash or card, redeem rewards.
- **Owner dashboard** (`/owner`): revenue, sales (void and CSV export), customers, menu, staff, WhatsApp log, loyalty settings and the check-in QR code.
- **Staff performance & commission** (`/owner/performance`): the cashier ticks which worker(s) washed each car. The page shows cars, revenue, commission, average per car, cars per day and member share per worker, plus the busiest hours. Commission exports to CSV for payroll.
- **English / Arabic**: every screen has an EN / عربي switch. Arabic switches the whole interface to right-to-left. The choice is remembered per device.
- **Offer campaigns** (`/owner/campaigns`): when business is slow, send an offer (e.g. 20% off today) on WhatsApp to all members, customers you haven't seen in X days, or those close to a reward. Each offer has its own branded image and a code the cashier types at the till; the page shows sent / used / revenue per campaign.
- **WhatsApp loyalty via Twilio**: customers scan a QR code at the counter and send "Check in". They appear on the cashier screen, get a stamp per wash, and receive a reward code when the card is full. Texting "balance" or "رصيد" returns their stamps.

Stack: Express + Postgres + React (Vite) + Tailwind CSS v4 + shadcn/ui (Radix). Deploys to Railway as a single service.

## Deploy to Railway

1. Push this folder to a GitHub repo.
2. In Railway: **New Project → Deploy from GitHub repo**, then pick the repo.
3. In the same project: **New → Database → PostgreSQL**.
4. On the app service, open **Variables** and add:
   - `DATABASE_URL` → `${{Postgres.DATABASE_URL}}` (reference variable)
   - `JWT_SECRET` → any long random string
   - `OWNER_PIN` → the PIN you'll use to sign in the first time
   - `NODE_ENV` → `production`
5. **Settings → Networking → Generate Domain.** Open it and sign in as Owner.

Tables are created on the first start, and a starter menu is added. Change the prices under **Services**.

Until Twilio is set up, the app runs in **test mode**: WhatsApp messages are saved to the WhatsApp log instead of being sent, so you can try everything.

## Connect WhatsApp (Twilio)

**Testing now (sandbox, no Meta approval needed):**
1. In the Twilio Console, go to **Messaging → Try it out → Send a WhatsApp message** and join the sandbox from your phone.
2. Set **"When a message comes in"** to `https://YOUR-DOMAIN/webhooks/whatsapp` (method POST).
3. Add these variables in Railway: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM=whatsapp:+14155238886`, `PUBLIC_URL=https://YOUR-DOMAIN`.
4. Message "Check in" to the sandbox number. You'll appear on the cashier screen.

**Going live:**
1. Register your own WhatsApp sender in Twilio (Messaging → Senders → WhatsApp senders). This needs Meta Business verification and a number that isn't already used on the WhatsApp app.
2. Create two **Content templates** in Twilio and submit them for approval (Utility category), in Arabic and English:
   - Stamp: `Thanks for visiting! Stamps: {{1}}/{{2}}` → set its SID as `TWILIO_TEMPLATE_STAMP`
   - Reward: `You've earned {{1}}! Your code: {{2}}` → `TWILIO_TEMPLATE_REWARD`
3. Change `TWILIO_WHATSAPP_FROM` to your number. The QR code under **Settings** updates automatically. Print it for the counter.

Why templates: WhatsApp only allows free-form text within 24 hours of the customer's last message. Customers who check in by QR are inside that window. Customers whose phone the cashier types in usually aren't, so those messages need an approved template.

## Run locally

```bash
cp .env.example .env      # set DATABASE_URL to a local Postgres
npm install
npm run build             # builds the frontend into client/dist
npm start                 # http://localhost:3000
```

For frontend work with hot reload, run `npm run dev` in the root and `npm --prefix client run dev` in a second terminal (Vite on :5173 proxies `/api`).

## Customer insights

**Customers → Insights** (all worked out from sales, so nothing to set up):
- **Customer groups**: VIP (4+ washes in 90 days), Regular, New (first visit in 30 days), At risk (later than their own usual gap, at least 30 days), Lost (90+ days), Not visited yet. Each group shows its share of revenue and an **Offer** button that opens a campaign aimed at that group.
- Repeat rate, share of new customers back within 30 days, typical gap between washes, average customer value, customers due back this week, reward redemption rate.
- New customers per week, and a retention table: of the customers who first came in each month, how many returned in months 1, 2 and 3.
- **Ad conversion** per campaign: used the code, came back during the offer (with or without the code), revenue, cost and return.

**Customers → All customers**: search by phone, name or plate; filter by group; see last visit, how often each customer comes, when they're due back (or how late they are), spend, average bill and offers used. Click a customer for their profile: stamp card, offers received, and full visit history.

## WhatsApp messages

- Customers get replies in the language they wrote in (Arabic by default). Print both check-in QR codes from Settings: Arabic (sends "تسجيل وصول") and English (sends "Check in").
- Check-in, balance, stamp and reward messages come with a personal stamp-card image in the Glow Area style, drawn by the server (`server/card.js`). Offers get an offer image.
- Only real check-ins count. Other messages ("thanks") get a short help reply and appear in the WhatsApp log.
- **WhatsApp → What customers get** shows every automatic message in both languages.
- Wording lives in `server/messages.js`. Templates for messages outside the 24-hour window: see `WHATSAPP_TEMPLATES.md`.
- Set `PUBLIC_URL` in Railway (or rely on Railway's own domain variable) so WhatsApp can fetch the images.

### WhatsApp costs

- **WhatsApp → Costs** shows this month's spend by message type (offers, template updates, replies in the 24-hour window, Twilio fee) and where the month is heading, plus a planner: enter cars per day, share of customers on WhatsApp, offers per month, and see the monthly cost.
- Each campaign shows its estimated cost before sending, how many customers need to use it to pay for it, and afterwards its real cost and return.
- Rates are Meta's rate card for Saudi numbers from 1 Oct 2026 (marketing $0.0576, utility $0.0107, first 1,000 replies a month free) plus Twilio's $0.005 per message. They're editable on the Costs tab when prices change.

## Workers, performance and commission

- Add washers under **Staff** with the role **Worker**. Workers don't sign in and have no PIN.
- On the till, the cashier taps one or more workers under "Who washed it?". The selection stays for the next car. If any workers exist, a sale can't be completed without choosing at least one.
- Set **Worker commission per car** on each service (Services page). A car's commission is the sum over its services.
- **Settings → When 2 or more workers wash one car**: split the commission between them (default), or pay each worker the full amount.
- Revenue credited is always split equally between the workers on a car.
- **Staff performance → Export CSV** gives:
  - *Commission summary*: one row per worker with cars, days worked, revenue and commission for the period, plus a total.
  - *Detailed*: one row per worker per car (date, time, sale #, services, plate, workers on the car, share, commission), so a worker can check their payout.
- Voided sales are excluded. Each car's commission is saved when it's sold, so changing a service's commission later only affects new cars.

## How the loyalty rules work

- One stamp per paid sale that includes a service marked "earns stamp". A free reward wash earns no stamp.
- When stamps reach the target (default 6), a 6-digit single-use code is issued and the card restarts.
- The reward takes up to "reward value" SAR off the bill (default 30).
- Voiding a sale removes its stamp and reopens any reward it used.
- Customers who text STOP or إلغاء stop receiving messages.

## Not included yet

- **ZATCA e-invoicing.** This POS does **not** produce ZATCA-compliant tax invoices (Phase 2 / Fatoora). Before you use it as your invoicing system, either integrate Fatoora or issue tax invoices from a certified system.
- Receipt printing, clock-in/clock-out, cash drawer counts, multiple branches.

## Brand

Colours come from the Glow Area artwork: warm black `#171614`, Glow orange `#DC5F26` (small-text buttons use `#C4501C` for contrast), stone `#F5F3F2`, ash `#E4E1E2`.
Fonts: Archivo (wide setting for headings, echoing the GLOW wordmark) and Alexandria for Arabic.
The orange glow on dark surfaces (login, till counter, sidebar) is taken from the car mat design.

## Code map

```
server/
  index.js      routes: auth, cashier, owner, WhatsApp webhook
  schema.sql    tables (created automatically)
  loyalty.js    stamps and reward codes
  whatsapp.js   the only file that talks to Twilio (swap for Meta Cloud API here)
brand/Logo.svg        source logo (from Logo.ai)
client/src/
  index.css           design tokens: Glow Area colours, glow effect, fonts
  components/GlowLogo.jsx   the logo as a component (full / wordmark / arabic)
  components/ui/      shadcn/ui components (add more with `npx shadcn add <name>` from client/)
  i18n.jsx            Arabic translations + RTL switch
  pages/Cashier.jsx   till screen
  pages/Login.jsx     staff picker + PIN pad
  owner/*             dashboard pages (Performance.jsx = staff performance)
```
