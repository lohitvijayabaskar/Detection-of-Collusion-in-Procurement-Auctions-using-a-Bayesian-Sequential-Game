# AAMAS 2027 demonstration: plan (draft, 2026-11-03)

Venue path: AAMAS 2027 demo, then ACM EC, then AAMAS main track. This plan covers the demo only.
Everything about the call comes from the [call for demonstrations](https://warwick.ac.uk/fac/sci/dcs/aamas2027/calls/call-for-demonstrations/),
read on 2026-11-03. The page mixes "AAMAS 2026" and "2027" in places, so the points marked *confirm* must be
checked with the track chairs (Reyhan Aydogan, Ferdinando Fioretto, addresses on the call page).

## 1. What the call requires

| item | requirement |
|---|---|
| Submission | 27 Dec 2026, 11:59 PM AOE; notification 27 Jan 2027; camera-ready 15 Feb 2027 |
| Paper | 4 pages, AAMAS 2026 format, LaTeX mandatory, style files unmodified. Pages 1-2 describe the system, page 3 references, page 4 setup requirements |
| Video | up to 5 minutes, QuickTime file or YouTube link, preferably linked on page 1 |
| Student projects | supervisor note on the student's contribution at the end (outside the page limit) |
| Review | not double-blind; names and affiliations encouraged; separate demo programme committee; brief evaluation report returned |
| Criteria | relevance to AAMAS, novelty and potential impact, quality and clarity of paper and video, audience engagement; a Best Demonstration award uses reviews and audience votes |
| Attendance | at least one author registers and presents in person (conference dates stated as 5-7 May 2027; location not in the call text, *confirm*) |

Base rate: about 44 of 67 demo submissions were accepted in 2026 (roughly 66 %, approximate; source:
the AAMAS 2026 welcome message). No estimate for 2027 exists.

## Decisions so far

- 2026-11-03: stack = FastAPI backend + React frontend (user's choice). Backend built and tested the same day
  (`demo/`, see `demo/README.md`); frontend scenes 1, 2, 3 and 5 built and checked in a browser the same day, then 42 frontend tests added.
  On 2026-11-08 a learning cartel agent was added as the multi-agent scene (IMP-9), instead of reusing the old RL environment. Still open: scene 4 in or out; authors, affiliations and travel; student status.

## 2. The demo in one sentence

An interactive testbed where a visitor sets up a procurement market, imposes a cartel scheme on the firms, and
watches our detectors and the published screens react tender by tender, with an honest scoreboard that also shows
where they fail.

Why this fits the call: an agent system in a simulated environment, an interactive tool for studying
collusion in multi-agent auctions, and something a visitor can use in two minutes. AAMAS relevance is the weak
point (firms are rule-based, cartels are imposed), so the demo should put the multi-agent view first: firms as
agents, a cartel as a coordinated coalition, a regulator-detector that observes only public bids.

## 3. Demo scenes

1. **Run a market.** Choose firms (6 to 30), tenders (20 to 60), cost spread, and a mechanism (rotation, cover
   bidding, complementary, price fixing, partial cartel, noisy/defecting, intermittent, bid suppression, or honest).
   Tenders play one by one: bids, the public estimate, the winner. A toggle reveals cartel members and the tenders
   where the cartel acted.
2. **Detector panel.** After the run, scores from our four detectors and the published methods (credited) with
   alarm thresholds drawn at the 5 % false-alarm level, and which screens fired. Per-feature contributions for
   the market where available.
3. **Play the cartel.** Sliders for the mechanism's parameters (cartel size, coverage, markup level); the user
   tries to lower the detectors' scores. This is the most interactive scene and the most agent-flavoured one.
4. **Be the regulator (optional).** The user flags tenders from public bids only, then compares with the
   detectors and the truth.
5. **Scoreboard and limits.** Precomputed tables and figures from `results/`: simulated macro AUC (ours lead
   nine published adaptations), the four mechanisms below 0.85, the real-tender result (the CV screen is best),
   and the false-alarm caveat. No claim beyond the logged numbers.

Real-data tab: **precomputed scores only, no raw bids, and hidden until the dataset licence is checked.**

## 4. Architecture

| part | choice | reason |
|---|---|---|
| Backend | FastAPI (Python) calling `bidrig` directly | the simulator, features and detectors are Python |
| Models | fit once, saved to disk, loaded at startup | live fitting is too slow; scoring is fast |
| Frontend | single-page app (React or plain TypeScript) with a charting library | tender-by-tender animation and sliders; a fast fallback is Streamlit |
| Packaging | one command to start; runs offline on a laptop; a recorded fallback for the video | conference networks are unreliable |
| Data | pregenerated pool of markets for instant replay plus live generation for small markets | keeps the UI responsive |

Measured today (2026-11-03): simulating a market takes about 0.004 s and extracting its features 0.36 s for a
default-size market (0.16 s for 8 firms by 20 tenders), so live runs are feasible. Not yet measured: model scoring
latency, memory of the loaded models, and large sparse markets (those took about 38 CPU-seconds each in earlier
builds, so they are not live).

Decisions for the user (marked *needs decision*): stack (FastAPI plus React, or Streamlit first); which scenes are
in scope (1, 2, 3 and 5 are core, 4 optional); authors, affiliations and who travels; whether it counts as a student
submission (needs the supervisor note).

## 5. Timeline (7.5 weeks to the deadline, aim to submit by 26 Dec)

| dates | work | done when |
|---|---|---|
| 3-9 Nov | Scope and decisions above; email the track chairs about the template, dates and location; obtain the AAMAS paper template (download needs approval); check the dataset licence; measure latency and memory | decisions recorded; template in hand |
| 10-23 Nov | Backend: market simulation endpoint, mechanism parameters, model loading, detector and published-screen scoring, tests; save pretrained models; precomputed scoreboard data | API passes tests; any market scores in under 2 s |
| 24 Nov-14 Dec | Frontend: scenes 1, 2, 5, then 3; accessibility and layout; a fallback mode with recorded runs | a first-time visitor completes scenes 1 to 3 unaided |
| 8-14 Dec | Paper draft (pages 1-2 system, 3 references, 4 setup needs); video script | draft circulated |
| 15-21 Dec | Record and edit the video (5 min or less); test on a clean machine; usability check with 3 to 5 outsiders; fix what they trip on | video and demo stable |
| 22-26 Dec | Final paper in the template, supervisor note if needed, submission to OpenReview | submitted a day early |

## 6. The paper (4 pages)

- Page 1: problem, what a visitor can do, the video link, one screenshot.
- Page 2: architecture and the scenes, the simulator and detectors in two paragraphs, the evaluation protocol in
  one, an honest results box (simulated lead, real-data limits, credited CV screen baseline).
- Page 3: references (every citation checked at source; the CV screen's original source is still unchecked).
- Page 4: setup requirements (laptop, screen, network not needed, power, table space).

## 7. Honesty guardrails for the demo

- Never show our detectors as beating published screens on real data; show the scoreboard as is.
- Label the CV screen and the published methods as not ours; say the published methods are our re-implementations.
- No raw real bids on screen; no real-data tab until the licence is checked.
- State the limits on screen: imposed cartels, four schemes below AUC 0.85, thresholds that did not carry over.
- Numbers on screen come from `results/`; nothing hand-typed.

## 8. Risks

| risk | likelihood | mitigation |
|---|---|---|
| AAMAS relevance judged weak | medium | multi-agent framing, scene 3, optionally a learning-firm scene later |
| Frontend or video not ready | medium | scenes 1, 2 and 5 first; a recorded fallback; a buffer of five days |
| Reviewers see little novelty | medium | the contribution is the interactive testbed plus the honest evaluation protocol, not a new detector |
| Template or location surprises | low to medium | email the chairs this week |
| Later double-blind submissions harmed by a named demo paper | unknown | check the ACM EC and AAMAS main-track policies before submitting |
| Real-data licence blocks the real tab | medium | ship precomputed scores only, or drop the tab |

## 9. Open items

- Confirm with the track chairs: template version, dates, conference location, and any prior-publication rule.
- Check the later venues' policies on a published demo paper.
- Check the dataset licence and the original source of the CV screen.
- Decide authors, affiliations, travel, and student status.
