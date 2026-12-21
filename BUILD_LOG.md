# Millet Mama development log

## Problem and decisions

The founder needs to prepare posts in advance and notice delivery problems quickly.
The first version uses one Express process and one SQLite file. It keeps scheduling and storage visible in a handful of functions. Telegram and Discord are allowed test channels. They do not cover the company's longer-term Instagram and LinkedIn goals.

    Topic + product → Express → OpenRouter → editable drafts
    Founder approval → server checks → SQLite → timer → Telegram or Discord
    Delivery result → SQLite → calendar and history

One row per channel keeps failures separate. Manual approval is required. The app checks common violations again before sending. Telegram scheduling uses Monday to Sunday in India. Completed simulations do not use up the real weekly allowance.

## Evidence and limitations

The first free model returned HTTP 429. A short completion budget also produced an empty response. Switching to openrouter/free with a larger budget returned two drafts through the local API. Free routing may change model or fail. Manual writing remains available.

Local tests cover weekly limits, approval, invalid drafts, competing timers and retry handling. Rate limits get three total attempts. Ambiguous delivery requires a manual check. History shows problems in the dashboard. There is no separate notification service. Link visits count requests including possible previews, not unique readers.

A person must still check implicit medical claims, product facts, competitor names and permissions. Keyword checks alone miss paraphrases. Drafts are only stored once scheduled. The prototype does not generate newsletters. External publishing, hosting and reviewer access remain unverified.

Estimated API spend is zero while using only free model requests within quota and test channels. Hosting cost and suitability still need verification. The brief sets a monthly budget below ₹5,000.

Codex generated the initial implementation and tests. Review the code personally and record your own changes, corrections and deployment results before submission.
