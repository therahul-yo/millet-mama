# Millet Mama

Use Node 22.22 or newer. This project uses Node's built-in SQLite module.
From this folder run `npm ci` once, then `npm start`. Open http://127.0.0.1:3017.
Run `npm test` in a second terminal. Tests use temporary in-memory databases.

The default is practice mode. OpenRouter is real, publishing is simulated.
Use an environment variable or copy .env.example to .env and fill in OPENROUTER_API_KEY.
Keep .env private. You can write both drafts yourself without an AI key.

## Lesson 1 — How does a product reach the screen?

1. Open data/products.csv. The first line gives each column a name.
2. Open content.js. The function read gets text from a file. parse turns the text into an array of objects. products[0].price_inr is the string "99".
3. Open server.js. Find GET /api/setup. Express listens for a request and responds with JSON. Open http://127.0.0.1:3017/api/setup to see that exact response.
4. Open public/app.js. Find start at the bottom. The for loop visits each product and adds an option to the product dropdown in public/index.html.

Try changing the option label to show the price too. Keep product.sku as the option value. Reload the page. Explain why changing the label does not change which product is selected.

## Lesson 2 — What happens when I click Generate?

In public/app.js look for get('generate').onclick. selection() reads two fields.
The api helper uses fetch to send them to POST /api/generate. A POST carries data to the server.
In server.js the server looks up the SKU and calls generate in content.js.
That function uses await to wait for OpenRouter while Node can serve other requests.
The returned object has two strings. The browser puts them in editable boxes.

Try typing your own topic and selecting Ragi Chips. Check the draft facts against the CSV. The AI does not decide whether a post is approved.

## Lesson 3 — Why do we need a database?

Choose Bajra Jaggery Cookies and enter "Sugar-free cookies". Check the approval box and schedule a future time.
The server should reject that claim. In content.js find checkPost and read the sweetener check.
Change your copy to "Sweetened with jaggery" and submit again after reviewing both drafts.

Follow editor.onsubmit → POST /api/posts → schedule in database.js.
The browser sends a timestamp in milliseconds. The server validates both drafts, then saves one row per selected channel.
BEGIN and COMMIT group the inserts so they succeed together. A rollback undoes a partial save.
Open http://127.0.0.1:3017/api/posts and find the two different IDs.

## Lesson 4 — How does scheduling work?

Set a time two minutes ahead. Close the tab and keep Node running.
In server.js setInterval calls runQueue every five seconds. In scheduler.js the query selects due rows.
The update changes Scheduled to Sending before waiting for the platform. A second timer cannot claim a row already marked Sending.
In publish.js practice mode returns Simulated. Reopen the page and check History.

Imagine Discord accepted a post but its reply got lost. We cannot know if it arrived.
Check delivery asks a person to look first. A clear rate limit instead gives us a time to retry.
The server must stay awake. If it is down, overdue posts run after restart.

## Lesson 5 — Practise a live change

Find the emoji test in tests/planner.test.js. Change the test to reject two emojis.
Run npm test and see why it fails. Change the limit and error message in checkPost.
Run npm test again, then restore the original two-emoji rule and test for the challenge.

## Live setup still to verify

Use only a test Telegram channel and a test Discord server. Set the bot token, destination chat ID and a Discord webhook URL without query parameters in the server environment. Set APP_PASSWORD for the founder login, PUBLIC_URL to the HTTPS origin without a trailing slash and LIVE=true only when ready for external posting. Never put keys in browser code or Git. Use a single always-on server with persistent storage for live.sqlite. The login username is founder. Use HTTPS. Practice and live databases are separate.

Before submission, test a real ten-minute schedule with the browser closed, check both destinations and the product links, then test revoked credentials. Confirm the host stays awake and keeps the database across restarts.
