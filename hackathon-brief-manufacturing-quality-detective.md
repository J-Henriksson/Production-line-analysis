# Diggibyte × Databricks AI Business Value Hackathon: Team Brief

**Our track: Manufacturing Quality Detective**
Prepared 27 Nov 2026 from the kick-off deck plus web research (sources at the end).

> **Key dates:** Hack Day is **Tue 1 Dec 2026**, with the demo due at **15:45**. The Grand Finale is **Wed 2 Dec 2026**, 10:00–13:00 CET, for two finalist teams.

---

## TL;DR

- **What:** a one-day build on Databricks. The deck lists 14 business challenges from Nordic companies. A 15th challenge comes from the organizer, and that's ours.
- **Judging:** one question. Each juror scores 1–10: *"If you were the general manager of this company, would you invest in putting this into production?"*
- **Our track:** build an AI "quality detective". It links production, machine, quality and customer-support data, finds recurring issues and their root causes, and predicts quality problems before they escalate.
- **Biggest risk:** no single company or dataset is behind our track, but the jury question assumes one company. We should pick one concrete (fictional) manufacturer, bring our own data, and put the payoff in SEK.
- **Biggest upside:** the best startup potential of all 15 tracks. The challenge is framed for a whole industry, and the slide shows 16 major manufacturers.
- **Main real-world competitor:** Axion (US). It raised a $37M Series B at a $300M valuation in Dec 2025.

---

## 1. Event overview

| | |
|---|---|
| **Name** | AI Business Value Hackathon (Diggibyte × Databricks) |
| **Organizer** | 2Hero |
| **Platform** | Databricks. Diggibyte provides the workspace and all hands-on technical support |
| **Theme** | Team up with leading Nordic companies to build AI solutions that create real, measurable business value |
| **Challenges** | The deck says "14 business challenges". It has 14 company challenges plus 2Hero's Manufacturing Quality Detective (ours) |
| **Hack Day** | Tue 1 Dec 2026, 08:30–20:30, Chas Academy, Arenavägen 61, floor 9, Stockholm |
| **Grand Finale** | Wed 2 Dec 2026, 10:00–13:00 CET (exact slot TBC), Stockholm Waterfront, Nils Ericsons Plan 4 |

**Who's who**
- **2Hero** is the organizer. Founder Peder Linder organizes AI hackathons with big tech companies (Google, AWS, Sinch). He has written about why manufacturers are embracing internal AI hackathons, and he owns our challenge.
- **Diggibyte** is a Databricks partner. It provides the workspace and tech support, and it organizes the Stockholm Databricks User Group.
- **Databricks** is the platform.

**Likely context for the finale (our inference, not in the deck):** Databricks' Data + AI World Tour Stockholm 2026 is on the same day, 2 Dec 2026. The 2025 Stockholm edition was held at Stockholm Waterfront. World Tour events are aimed at Databricks customers, prospects and partners. The "hundreds of executives" at the finale are probably that audience.

There's no public event page for the hackathon itself, so all event details below come from the kick-off deck.

---

## 2. Schedule

### Before Hack Day
- **20 Nov, 11:00–12:30:** "Get started with Databricks" session (already held).
- **Now:** join Discord and find your team and challenge (done: we're on Manufacturing Quality Detective). Keep the team meetings going and get a hello-world running on the platform.

### Hack Day: Tue 1 Dec (Chas Academy)

| Time | What |
|---|---|
| 08:30 | Registration & breakfast |
| 09:10 | Welcome & lightning talks |
| 12:00 | Lunch |
| 14:00 | Fika |
| **15:45** | **Demo submission deadline** |
| 17:10 | Team presentations |
| 18:45 | Finalists announced (2 teams) |
| 19:00 | Celebration dinner |
| 20:30 | End |

**Our estimate:** after the morning talks and lunch, there are only about 5–6 hours of real build time before 15:45. Prepare everything we can in advance: data, architecture, app skeleton and pitch.

### Grand Finale: Wed 2 Dec
Two finalist teams present to hundreds of executives at Stockholm Waterfront, sometime between 10:00 and 13:00 CET (exact time TBC).

---

## 3. Judging

Each jury member answers **one question** per team, on a 1–10 scale:

> **"If you were the general manager of this company, would you invest in putting this into production?"**
> 1 = Not likely at all · 10 = Extremely likely

**What this means for us**
- Business value beats technical novelty. Lead with money: cost of poor quality, warranty cost, scrap and rework, and time to root cause.
- Show it's ready for real use: governed data, a realistic way to plug into existing systems, a human approval step and an audit trail.
- Our track has no single company, so pick **one concrete manufacturer persona** and pitch to *its* general manager.

---

## 4. Rules, communication and support (from the deck)

- **Team formation:** you're placed in a team after joining Discord and get a private team channel.
- **Responsiveness:** check the team channel at least once a day. Don't wait for teammates who don't respond; make decisions and they'll follow.
- **Display name:** use your real name, plus your company if you like, e.g. "Peder Linder (2Hero)".
- **Discord tags:** `@2Hero` reaches the staff (support, team formation). `@<team-name>` pings all teammates.
- **Databricks workspace:** provided by Diggibyte. Login details arrive by email.
- **Tech support:** all hands-on support comes from Diggibyte's Databricks experts. The support channel is still a placeholder in the deck, so ask `@2Hero` where it is.
- **Organizers' prep advice:**
  1. Keep team meetings going, and book the next one at the end of each meeting.
  2. Learn the tools by building a hello-world app that runs on every teammate's laptop.
  3. Stay responsive in the team channel.

---

## 5. Our track: Manufacturing Quality Detective

**Challenge owner:** Peder Linder, Founder of 2Hero (the organizer)

**Companies on the challenge slide (16):** Alfa Laval, Sandvik, Boliden, DeLaval, Atlas Copco, SKF, ASSA ABLOY, Epiroc, Tetra Pak, Saab, Orkla Care Sverige, Getinge, Hexagon, Volvo, Electrolux, Scania.

**The problem (from the slide):** manufacturers collect lots of production, machine, quality and customer-support data. Even so, finding what causes product defects is still hard. Quality issues are often found too late, which leads to costly rework, customer complaints and production delays.

**What the solution must do:**
1. Use **AI** and run **on Databricks**.
2. Analyze **production data**, **machine performance**, **quality records** and **customer support cases**.
3. **Detect recurring issues.**
4. **Identify likely root causes.**
5. **Predict quality problems before they escalate.**
6. Help manufacturers **reduce defects**, **resolve customer issues faster** and **keep improving product quality**.

**Open questions for `@2Hero` (ask ASAP)**
- Is a dataset provided for this track, or do we bring our own (synthetic or public)?
- Should we pitch to a specific company? Who on the jury represents manufacturers?
- What exactly is due at 15:45 (video, link, slides?), and how long is each presentation?
- Are we allowed to prepare code and data before Hack Day?
- **Who owns the IP in what we build?** This matters a lot if we want to continue as a startup.

---

## 6. Market context for this track

### The pain in numbers
- Axion, a vendor, claims poor product quality costs manufacturers up to **10% of annual revenue**. Treat this as an upper bound.
- McKinsey (automotive): manufacturers often only spot a quality issue once similar warranty claims pile up. By then, containing it is expensive.
- McKinsey (automotive): **85%** of manufacturers are still early or midway in pulling their quality data together. Only **18%** use AI in production to predict issues, so the market is early.
- McKinsey: leading industrial companies that added AI/ML to their usual quality tools cut warranty costs by up to **30%**.

### Who already sells this

| Player | What it does | Notes |
|---|---|---|
| **Axion** (formerly Axion Ray), US | AI "customer quality intelligence": industry-specific AI plus human review steps to spot emerging product issues early and fix them faster | $37M Series B in Dec 2025 (led by Salesforce Ventures) at a $300M valuation. About $62–64M raised in total. Used in automotive, aerospace, medtech and electronics |
| **Siemens Teamcenter Quality + Instrumental** | AI root-cause analysis on manufacturing images and test data, feeding corrective-action workflows | The big-vendor option |

### Possible ways to stand out (ideas to test, not claims about competitors)
- **Built for Databricks:** runs inside the manufacturer's own Databricks workspace under Unity Catalog, so data is never copied to an outside system.
- **Nordic/European focus:** Swedish-language support tickets, European industrial customers, and the ISO 9001 / 8D workflows quality teams already use.
- **One loop:** complaint → serial number → batch → machine, supplier lot and shift → containment and 8D report, all in one tool.
- **Distribution:** apps can now be listed on Databricks Marketplace.

### Startup path if we continue
- **Built-On Databricks Startup Challenge:** a global competition for early-stage B2B startups building on Databricks. An earlier edition's grand prize included up to **$600k** of Databricks Ventures investment.
- **Databricks for Startups** program.
- **Design partners:** the 16 manufacturers on our slide and the organizer's network.

---

## 7. Our assessment of this track

Each criterion is scored 1–5, where 5 is best. Real-world competition counts double, so the maximum is 25.

| Jury appeal | Startup potential | Few teams at hackathon | Little real-world competition | Total |
|---|---|---|---|---|
| 3 | 4 | 3 (guess) | 2 | **14 / 25 (#3 of 15)** |

- **Strengths:** the biggest market and the track that looks most like a startup, since it's framed for a whole industry. We also get the organizer's network of manufacturers, and the market is early.
- **Risks:** no single company or dataset, and the jury question assumes one company. It may be a popular track, and there's a well-funded US competitor.

---

## 8. Suggested game plan (prep before Tuesday)

### 8.1 Pick a persona company
Invent a Swedish industrial manufacturer, e.g. one making pumps, valves or heat-exchanger parts, with field service and warranty. Give it rough numbers (revenue, units per year, warranty cost, scrap rate), and **state every assumption** on the business-case slide.

### 8.2 Build linked fake data with planted root causes
No public dataset combines all four required sources, so we generate our own:

| Table | Key fields |
|---|---|
| `products` | product_id, family, variant |
| `production_batches` | batch_id, product_id, line, machine_id, shift, operator_team, supplier_lot_ids, start/end time |
| `machine_telemetry` | machine_id, timestamp, vibration, temperature, torque, cycle_time, alarm_code |
| `quality_inspections` | batch_id / serial, test, measurement vs spec, pass/fail, defect_code |
| `supplier_lots` | lot_id, supplier, component, received date, incoming-inspection result |
| `units_shipped` | serial → batch → customer, region, ship date |
| `support_cases` | case_id, serial, created date, channel, free text (Swedish + English), symptom, resolution, warranty cost (SEK) |

- **Plant 2–3 root causes** for the detective to find. Examples: a bad batch of seals from one supplier that starts leaking weeks after delivery, a machine whose growing vibration produces parts outside tolerance, or a settings change on one line. Add realistic noise.
- **Optional public datasets for realism:** UCI SECOM (pass/fail data from a semiconductor process), Bosch Production Line Performance (Kaggle), AI4I 2020 Predictive Maintenance (UCI), Steel Plates Faults (UCI), MVTec AD (images of visual defects). **Check the licenses.** Some ban commercial use, which matters if we become a startup.

### 8.3 Demo storyline (about 3 minutes)
1. **Alert:** "leakage" complaints are up sharply this week.
2. **Triage:** AI groups and translates the tickets, then links serial numbers to production batches.
3. **Investigation:** the detective tests suspects (supplier lot, machine, shift, date) and ranks them with evidence and a confidence level.
4. **Root cause:** e.g. supplier lot X on machine M7, with the evidence shown step by step.
5. **Prediction:** N units in the field or warehouse are at risk, so contain them now.
6. **Action:** draft an 8D report and corrective actions, and have a human approve them.
7. **Money:** SEK saved per year (warranty, rework, scrap), and time to root cause cut from weeks to hours.

### 8.4 Databricks building blocks
First check what's enabled in the hackathon workspace, since some features are only available in certain regions.
- **Delta tables + Unity Catalog:** access control and data lineage, which back up the "ready for production" story.
- **Pipelines** (Lakeflow / Spark Declarative Pipelines): loading and transforming the data.
- **AI Functions / model serving endpoints:** classifying, translating and pulling key fields out of support tickets.
- **Agent Bricks**, or an agent deployed on **Databricks Apps**: the detective agent.
- **Genie:** plain-language questions over the quality data.
- **AI/BI dashboards:** the quality overview.
- **MLflow:** models and agent tracing.
- **Databricks Apps:** the detective screen users interact with.

### 8.5 Pitch structure
Open with the cost of the quality problem, then show the detective live. Close with how it goes into production (governed, a human approves, runs in the customer's own Databricks workspace) and the startup vision.

### 8.6 Checklist before Tuesday
- [ ] Ask `@2Hero` the open questions in section 5: dataset, what's due, presentation length, jury, IP, support channel
- [ ] Everyone logs in to the Databricks workspace and runs a hello-world
- [ ] Agree on the persona company and the business-case numbers
- [ ] Generate the fake dataset and load it into Unity Catalog
- [ ] Build basic versions of the pipeline, ticket classifier, detective agent, dashboard and app
- [ ] Write the demo script and 3–5 pitch slides, then rehearse with a timer
- [ ] Split roles: data/pipelines · ML/agent · app/UI · pitch/business case

---

## 9. All 15 challenges (for reference)

| # | Company | Track | Challenge owner | Challenge in one line |
|---|---|---|---|---|
| 1 | Skandia | Advisory Meeting Insights | Michael Andersson, Head of Corporate Business Development | Turn meeting documents and transcripts into searchable customer insights: assets held elsewhere, unmet needs, Q&A across meetings |
| 2 | Oriola | Warehouse Profitability Optimizer | Christy Jacob, Data & AI Product Manager | Analyze customer profitability, warehouse use and servicing costs. Decide which customers to keep, reprice or reconsider, judge prospects, and maximize profit within capacity |
| 3 | Ahlsell | Automated BI Migration | Anna Bongenhielm, Head of Analytics | Automate moving SQL Server data and Power BI reports to Databricks (preferably dbt), comparing codebases and generating the transformations |
| 4 | Anticimex | Intelligent Payroll Control | Denise Carlsson, HR Operations Manager | Find payroll anomalies across systems, rank them by risk, explain why each was flagged and recommend actions on a dashboard |
| 5 | Alfa Laval | Brand Consistency Monitor | Kim Gustafsson, Global Digital Brand Lead | Collect brand content from online sources, flag off-brand content, and show it on a dashboard with alerts |
| 6 | Sparbanken Syd | Smart Transaction Monitor | Peter Appelros, CIO & CDO | Find recurring payments, unused subscriptions and possible fraud, rank them by financial impact and recommend actions to customers |
| 7 | SKF | Predictive Maintenance Optimizer | Renato Neves, Head of AI Center of Excellence | Wind turbines: spot anomalies and estimate remaining component life from sensor data, then prioritize and schedule maintenance |
| 8 | Skanska | Construction Digital Twin | Oskar Lundberg, Innovation & Development Lead | Combine site photos and 360° captures with BIM models (digital twins) to track construction progress and issues remotely |
| 9 | ATG | Retail Partner Value Optimizer | Johan Korssell, Head of B2B Sales, AB Trav och Galopp | Predict the advertising and business value of retail locations from internal and external data, with performance tracking and scenario simulation |
| 10 | Alfa Laval | Strategic Workforce Planner | Pernilla Fischione, Strategic Workforce Planning Manager | Forecast which skills will be needed over 0–5 years from business, workforce and market data, with scenarios and action plans |
| 11 | Tele2 | Unified Lakehouse Architecture | Samrat Ghosh, Lead Data & AI Architect | A vendor-neutral layer of shared data definitions over Iceberg/Delta tables, testing whether Unity Catalog works across Snowflake and Couchbase |
| 12 | Alfa Laval | Customer Journey Optimizer | Markus Bässe, IT Manager Data & Analytics | Turn customer-portal activity into a dashboard: customer journeys, abandoned carts, drop-off points and sales leads |
| 13 | SEB | Customer Conversation Insights | Gabriella Wigren, Acting CPO | Transcribe and analyze customer conversations for trends, recurring issues, sentiment and weekly changes, then recommend product improvements |
| 14 | Telia Company | Product Intelligence Platform | Daniel Engdahl, IoT Solution Manager | Compare product features with competitors and market demand, track competitor releases and automate responses to RFPs (requests for proposal) |
| 15 | 2Hero (16 manufacturers) | **Manufacturing Quality Detective (ours)** | Peder Linder, Founder | Use production, machine, quality and support data to find recurring issues and root causes, and predict quality problems |

---

## 10. Appendix: our track ranking

Each track got 1–5 (5 = best) on jury appeal, startup potential, few teams at the hackathon (a guess) and little real-world competition. Real-world competition counts double, so the maximum is 25.

| Rank | Track | Total | Main existing players found |
|---|---|---|---|
| 1 | Oriola: Warehouse Profitability | 21 | Easy Metrics (profit tracking for 3PL warehouses), warehouse billing systems, cost-to-serve consultancies |
| 2 | ATG: Retail Partner Value | 16 | Scientific Games (lottery retail analytics), foot-traffic data firms (Placer.ai) |
| 3 | **Manufacturing Quality Detective (ours)** | **14** | Axion, Siemens + Instrumental |
| 4 | Anticimex: Payroll Control | 13 | Celery, SAP payroll assistant, SoftOne, Visma PayrollDetect, Deel |
| 5 | Alfa Laval: Workforce Planner | 11 | Workday, Anaplan, Pigment, Dayforce, Orgvue, Visier |
| 5 | Alfa Laval: Brand Monitor | 11 | IntelligenceBank, Red Points, BrandShield |
| 7 | Skandia: Meeting Insights | 10 | Jump, Zocks, Aveni |
| 7 | Telia: Product Intelligence | 10 | Klue, Crayon, Tendium, many AI startups for RFP answers |
| 7 | Ahlsell: BI Migration | 10 | Databricks Lakebridge (free), BrickShift, Datafold |
| 10 | SKF: Predictive Maintenance | 9 | SKF's own monitoring services, Aerones, SkySpecs |
| 10 | Skanska: Digital Twin | 9 | Buildots, OpenSpace, Track3D |
| 10 | Alfa Laval: Customer Journey | 9 | Optimizely B2B Analytics, analytics built into e-commerce platforms |
| 10 | Tele2: Unified Lakehouse | 9 | Apache Ossie (formerly Open Semantic Interchange) coalition, Unity Catalog, Apache Polaris |
| 14 | SEB: Conversation Insights | 8 | Enterpret, Chattermill, Solidroad |
| 14 | Sparbanken Syd: Transaction Monitor | 8 | Minna (owned by Mastercard), already inside Swedbank's app as Abonnemangshjälpen |

---

## Sources

**Event**
- Kick-off deck: *Kick-Off: Diggibyte/Databricks Business Value Hackathon* (PDF, 29 slides)
- Peder Linder (2Hero): https://se.linkedin.com/in/pederbl
- Diggibyte as organizer of the Stockholm Databricks User Group: https://usergroups.databricks.com/events/details/databricks-user-groups-stockholm-databricks-user-group-presents-databricks-customer-data-journey-with-adlibris/
- Data + AI World Tour 2026 dates (Stockholm, 2 Dec 2026): https://www.databricks.com/jp/p/webinar/apac-data-ai-world-tour-2021
- 2025 Stockholm World Tour at Stockholm Waterfront: https://www.solita.fi/events/databricks-data-ai-world-tour
- World Tour audience (customers, prospects, partners): https://www.databricks.com/jp/dataaisummit/worldtour?region=amer

**Manufacturing-quality market**
- Axion Series B and $300M valuation: https://www.axios.com/pro/supply-chain-deals/2025/12/15/manufacturing-flaw-detection-axion-ray-300-million
- Axion Series B details: https://pulse2.com/axion-ray-37-million-series-b/ · https://www.axion.com/news/axion-raises-37m-series-b-to-power-the-future-of-american-manufacturing
- Axion sectors and total raised: https://www.cbinsights.com/company/axion-ray
- Axion's "up to 10% of revenue" claim: https://siliconangle.com/2024/03/12/ai-startup-axion-ray-raises-17-5m-enhance-technical-issue-detection-manufacturers/
- McKinsey, AI in automotive quality: https://www.mckinsey.com/industries/automotive-and-assembly/our-insights/how-ai-is-transforming-automotive-quality-operations
- McKinsey, quality and warranty analytics: https://www.mckinsey.com/business-functions/operations/our-insights/transforming-quality-and-warranty-through-advanced-analytics
- Siemens Teamcenter Quality + Instrumental: https://blogs.sw.siemens.com/partners/ai-analysis-to-find-root-cause/

**Databricks and the startup path**
- Built-On Databricks Startup Challenge 2026: https://databricks.com/blog/celebrating-winners-2026-built-databricks-startup-challenge
- Earlier edition's prizes: https://www.databricks.com/blog/innovation-meets-intelligence-announcing-winners-built-databricks-startup-challenge
- Data + AI Summit 2026 launches (Apps on Marketplace, Genie, Agent Bricks): https://qubika.com/blog/everything-databricks-announced-dais-data-ai-summit-2026/ · https://www.flexera.com/blog/perspectives/databricks-data-ai-summit-2026-recap-genie-one-ltap-lakehouse-rt-and-every-major-launche/
- Release notes (Agent Bricks Supervisor Agent, agents on Databricks Apps, region limits): https://docs.databricks.com/release-notes/product/2026/february.html

**Ranking appendix**
- Easy Metrics: https://mhlnews.com/new-products/product/55264538/3pl-profitability-management-tool
- Cost-to-serve consultancy example (Haskoning): https://www.haskoning.com/en/projects/manufacturer-improves-supply-chain-with-integrated-data-insight
- Scientific Games: https://europeangaming.eu/portal/latest-news/2024/09/09/166201/scientific-games-sciq-technology-rolls-out-at-colorado-lottery-retailers-positively-impacting-sales-at-participating-chain-stores/
- Placer.ai: https://www.cbinsights.com/compare/placerai-vs-unacast
- Celery: https://www.recruiterslineup.com/best-payroll-monitoring-software/ · https://www.g2.com/products/celery/reviews
- SAP payroll assistant (Sweden): https://www.sap.com/sweden/use-cases/joule-assistant/payroll-ai
- SoftOne payroll checks: https://www.softone.se/wp-content/uploads/2025/12/Lonekontroller.pdf
- Visma PayrollDetect: https://docs.resolve.visma.com/payroll-detect
- Deel: https://www.deel.com/blog/ai-payroll-error-detection/
- Workforce planning tools: https://resources.rework.com/tools/workforce-management/best-workforce-planning-software-2026 · https://gazette.com/2025/09/18/visier-expands-strategic-workforce-planning-suite-with-ai-powered-org-design/
- IntelligenceBank: https://www.newswire.com/view/content/intelligencebank-launches-ai-powered-logo-detection-for-brand-compliance
- Red Points: https://www.redpoints.com/usecase/brand-abuse-monitoring/
- Jump & Zocks: https://www.contentgrip.com/jump-zocks-series-b-advisor-notetakers/
- Aveni: https://itbrief.co.uk/story/aveni-raises-gbp-12-million-for-ai-assurance-tools
- Klue: https://techcrunch.com/2021/12/01/ai-powered-competitive-enablement-platform-klue-lands-62-million-led-by-tiger-global
- Crayon: https://simplify.jobs/c/Crayon
- Tendium: https://tendium.com/se/lp/fi-landing-campaign
- Lakebridge: https://www.databricks.com/blog/introducing-lakebridge-free-open-data-migration-databricks-sql
- BrickShift: https://www.latentview.com/blog/bi-migration-to-databricks-brickshift-guide/
- Datafold: https://www.datafold.com/blog/lakebridge-alternatives/
- SKF remote monitoring: https://evolution.skf.com/reducing-wind-turbine-operating-costs-through-a-statistical-approach/
- Aerones: https://www.power-technology.com/news/aerones-wind-turbine-robotic-technology
- SkySpecs: https://annarborusa.org/news/skyspecs-raises-20m-to-fuel-global-growth-and-innovation/
- Buildots, OpenSpace, Track3D: https://www.ynetnews.com/business/article/bkvw3ybkfx · https://runtimewire.com/article/buildots-raises-130m-construction-ai-megaprojects
- Optimizely B2B Analytics: https://support.optimizely.com/hc/en-us/articles/4413199670797
- Apache Ossie: https://snowflake.com/en/blog/apache-ossie-open-semantic-interchange-incubator
- Enterpret: https://www.businesswire.com/news/home/20241204277928/en
- Chattermill: https://techcrunch.com/?p=2452899
- Solidroad: https://thenextweb.com/news/solidroad-25-million-series-a-ai-customer-support-qa
- Minna in Swedbank's app: https://www.realtid.se/bors-finans/swedbank-vassar-sin-app-med-fintech-tjanst/
- Mastercard buys Minna: https://seekingalpha.com/news/4155102-mastercard-agrees-to-buy-subscription-management-software-startup-minna
