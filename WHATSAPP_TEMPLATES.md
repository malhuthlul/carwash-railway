# WhatsApp templates for Glow Area

WhatsApp only lets a business send **free text** to a customer within 24 hours of that customer's last message.
Check-ins, balance replies and the "thanks" after paying usually fall inside that window (the customer scanned the QR
on arrival), so they go out as normal messages with the card image.

Outside the window you need **templates approved by Meta**. The app uses three, each in Arabic and English:

| Template | Category | Railway variables |
|---|---|---|
| Stamp update | Utility | `TWILIO_TEMPLATE_STAMP_AR`, `TWILIO_TEMPLATE_STAMP_EN` |
| Card complete | Utility | `TWILIO_TEMPLATE_REWARD_AR`, `TWILIO_TEMPLATE_REWARD_EN` |
| Offer (campaigns) | Marketing | `TWILIO_TEMPLATE_OFFER_AR`, `TWILIO_TEMPLATE_OFFER_EN` |

If a template isn't set, the app sends free text, which only works inside the 24-hour window or in the Twilio sandbox.

## How to create one in Twilio

1. Twilio Console → **Messaging → Content Template Builder → Create new**.
2. Name it, pick the language (Arabic or English), content type **Media**.
3. **Media URL**: `https://YOUR-DOMAIN/wa/img/stamp/{{5}}` (use the path shown for each template below).
   Use your Railway domain. The last variable is filled in by the app with each customer's personal card image.
4. Paste the body below, keep the variable numbers exactly as written.
5. Add the sample values (Meta needs them to review), then **Submit for WhatsApp approval** with the category shown.
6. When approved, copy the template's **SID** (starts with `HX`) into the matching Railway variable.

Also set `PUBLIC_URL=https://YOUR-DOMAIN` in Railway so image links point to your app.

---

## 1. Stamp update (Utility)

Media URL: `https://YOUR-DOMAIN/wa/img/stamp/{{5}}`

**Arabic** (`glow_stamp_ar`, language: Arabic)
```
شكراً {{1}} لاختيارك جلو إيريا ✨
بطاقتك الآن {{2}} من {{3}}
باقي {{4}} وتحصل على مكافأتك 🎁
```

**English** (`glow_stamp_en`, language: English)
```
Thanks {{1}} for washing with Glow Area ✨
Your card is now at {{2}} of {{3}}
{{4}} more to your reward 🎁
```

Samples: `{{1}}` Fahad / فهد · `{{2}}` 4 · `{{3}}` 6 · `{{4}}` 2 · `{{5}}` `sample.png`

## 2. Card complete (Utility)

Media URL: `https://YOUR-DOMAIN/wa/img/stamp/{{4}}`

**Arabic** (`glow_reward_ar`)
```
مبروك {{1}} 🎉 اكتملت بطاقتك في جلو إيريا
مكافأتك: {{2}}
رمزك: *{{3}}*
اعرض هذه الرسالة عند الكاشير
```

**English** (`glow_reward_en`)
```
Congratulations {{1}} 🎉 Your Glow Area card is full
Your reward: {{2}}
Your code: *{{3}}*
Show this message at the counter
```

Samples: `{{1}}` Fahad · `{{2}}` Free exterior wash / غسيل خارجي مجاني · `{{3}}` 482915 · `{{4}}` `sample.png`

## 3. Offer (Marketing)

Media URL: `https://YOUR-DOMAIN/wa/img/offer/{{5}}`

**Arabic** (`glow_offer_ar`)
```
{{1}}، عرض خاص من جلو إيريا ✨
{{2}}
استخدم الرمز *{{3}}* عند الكاشير، ساري حتى {{4}}
```
Add a **Quick reply button**: `إلغاء الاشتراك`

**English** (`glow_offer_en`)
```
{{1}}, a special offer from Glow Area ✨
{{2}}
Use code *{{3}}* at the counter, valid until {{4}}
```
Add a **Quick reply button**: `Stop offers`

Samples: `{{1}}` Fahad · `{{2}}` 20% off any wash today · `{{3}}` GLOW20 · `{{4}}` 20 December · `{{5}}` `sample.png`

---

### Notes
- Meta rejects templates that start or end with a variable, or are mostly variables; the wording above avoids both.
- Marketing messages cost more than utility ones, and Meta limits how many marketing messages one person receives
  from all businesses. The app skips anyone who got an offer in the last 7 days (change it in Settings).
- A customer who replies `STOP`, `إلغاء` or taps the quick-reply button stops getting messages from the app.
