# Health data and the hosting providers

Reviewed on 2026-12-21 from the providers' own documents (Render DPA 2024.12.19, Supabase DPA 2.1, Vercel DPA effective 2026-03-31).

## Finding

Injury availability (body zone, dates, status) is data concerning health. It is stored in Supabase and is also **seen by Vercel**: pages are rendered by Next.js on Vercel and every API call goes through the Vercel relay (`/api/backend/*`).

| Provider | Position on health data |
|---|---|
| Vercel | Schedule 1, section 6: customers are **prohibited** from including sensitive data or special categories of data in Customer Data. Applies to Pro and Enterprise plans; the DPA does not cover other plans. |
| Supabase | Allowed, but the customer certifies it holds the explicit consent of the data subjects for sensitive data (section 4(d)); no US health records (HIPAA) without a separate agreement. |
| Render | The customer decides what data it sends, subject to restrictions in the Terms of Service `[TO VERIFY]`. |

## Options (to decide with issue #112)

1. **No health data anywhere**: keep only an "unavailable until" status without the body zone. Nothing sensitive reaches Vercel.
2. **Keep the body zone, move the web front to a provider whose terms allow it** (for example host Next.js on Render next to the API, in Frankfurt), with explicit consent recorded in the app (issue #106).
3. **Keep Vercel and obtain a written exception** from Vercel (not expected on a standard plan).

Until one is chosen, the contractual position with Vercel is not clean for the injury feature.
