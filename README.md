# BayBrief

BayBrief is a service-advisor desk for independent auto repair shops. It turns a technician’s shorthand and photos into a plain-English inspection and a parts-and-labor estimate, lets the customer approve or decline each line, and keeps every decline on a win-back board with a draft text a person reviews before anything goes out.

![BayBrief landing page](docs/screenshot.png)

This repository is a static prototype. The “AI” is a rulebook that runs in the browser. It does not call a model, and it does not send a text. Maple Street Auto and every customer in the demo are fictional. Prices on the marketing page are examples, not an offer.

## Pain point

Technicians write for the next person under the car: `LF pad 3mm, rotor scored, cab filter dirty`. The service advisor is the one who has to turn that into something a customer understands, usually while the phone is ringing. Building a parts-and-labor estimate can take 20–30 minutes ([CarSignal, via Angels Round](https://www.angelsround.com/p/carsignal)). A vague call is easy to decline, because the customer never saw the measurement. The declined and deferred lines then sit on the repair order and rarely get a second, specific ask.

## Target users

Independent auto repair shops with about 1 to 10 bays, where one advisor writes the estimate, explains it, and is also the person who would have to follow up. The sample shop in the demo is Maple Street Auto, a fictional shop in Portland.

## Why it's fundable now

Money is moving into the service lane, on both the dealership side and the independent-shop side. The sources below are the only figures used here.

- [DealerCopilot](https://www.prnewswire.com/news-releases/dealercopilot-closes-oversubscribed-5-million-seed-round-led-by-autotech-ventures-to-bring-ai-to-the-dealership-service-lane-302962495.html) closed an oversubscribed $5 million seed, led by Autotech Ventures, on December 9, 2026, to bring AI to the dealership service lane. It is live in about 50 dealerships and past $1 million ARR. That is the franchise lane, not the independent shop, and it shows investors will fund software that sits with the advisor.
- [CarSignal (YC S26)](https://www.angelsround.com/p/carsignal) is building an AI operating platform for independent auto repair shops, and says building a parts-and-labor estimate can take 20–30 minutes. That is the same hour BayBrief is aimed at.
- [Olelo Intelligence](https://www.prnewswire.com/news-releases/olelo-intelligence-raises-1m-led-by-hawaii-angels-to-scale-ai-sales-platform-for-high-volume-auto-repair-shops-302662043.html) raised a $1 million angel round in January 2026, led by Hawaii Angels, for AI sales coaching in high-volume auto repair shops. The company cites nearly 300,000 US automotive service locations.
- [Pitz](https://dealroom.co/news/133211-pitz-raises-2-9m-extension-to-bring-ai-auto-repair-platform-to-the-us/) raised a $2.9 million extension in June 2026 for an AI auto repair platform and plans a US entry by the end of 2026.

Competitors such as Carly and Gearboxly already market declined-work follow-ups. A reminder on its own does not fix the step that loses the job: the technician’s note never becomes an estimate the customer trusts. BayBrief’s angle is that step and the win-back board in one tool, with a person still reviewing every draft before it can send.

## How to run

No install and no build. The pages are static HTML, CSS, and JavaScript. Paths are relative, so the same files work from disk and from GitHub Pages.

- Open `index.html` in a browser. The demo desk is `app/index.html`.
- Or use the GitHub Pages site: [https://shelly6243346.github.io/baybrief/](https://shelly6243346.github.io/baybrief/)

The waitlist form (name, shop name, email, number of bays) and the desk (repair orders, approvals, settings, win-back reviews) are stored in this browser’s local storage. Nothing is uploaded. **Reset demo data** in the app puts Maple Street Auto back and leaves waitlist signups alone. Inspection language is produced by templates. The builder is labeled as a simulated demo.

## Next steps

- Keep a person in front of every message, then send from the shop’s own number only after they approve the draft.
- Price lines from the shop’s parts catalog and labor guide instead of the starter prices in the simulator.
- Let the technician attach real photos, with a clear consent step before a customer sees them.
- Separate logins for the technician, the advisor, and the owner, still inside one repair order.
- Replace the in-browser templates with a model only where a rule cannot read the note, and still show the advisor the sentence before it is customer-facing.

## License note for fonts

Fraunces and Figtree are shipped under the SIL Open Font License. See `fonts/Fraunces-OFL.txt` and `fonts/Figtree-OFL.txt`.
