# AAMAS 2027 demonstration paper: outline, video script and open decisions

Status: a plan, not a paper. **Claims chosen by the user on 2026-11-09: all four groups in the table below.** The
claims are from `docs/claims_table.md`; each must appear with its caveat. Format details below are from the AAMAS 2026 demo call; the 2027 page
(https://warwick.ac.uk/fac/sci/dcs/aamas2027/calls/call-for-demonstrations/) confirmed the dates (submission 27 Dec 2026,
notification 27 Jan 2027, camera-ready 15 Feb 2027, all 11:59 pm AOE) but its page limit and video rules were not
confirmed, and it contains text copied from 2026. Confirm with the demonstrations chairs before writing to the format.

## What the demo is (one paragraph, safe to reuse)

A web testbed where a visitor watches sealed bids arrive tender by tender and sees four of our detectors (and nine
credited re-implementations of published methods) answer live, then plays the cartel ("Beat the agent"), the regulator
("Be the regulator") or the buyer ("The buyer's side"), watches learning cartel members decide whether to defect
("Cartel members decide"), and sees why a detector alarmed ("Why this score?"). Everything runs on simulated markets; a
real-tender scoreboard exists but is off by default.

## Four-page structure (AAMAS template; the 2026 template had references on page 3 and set-up requirements on page 4)

1. **Page 1** Title, abstract, video URL (preferably on page 1), the problem in three sentences, what a visitor does.
2. **Page 2** System: simulator and detectors (what is ours, what is credited), the live loop (stream of per-tender
   scores), the five interactive scenes, architecture in one figure.
3. **Page 3** What a visitor learns (the evidence behind each scene, with its caveat) and references.
4. **Page 4** Demonstration set-up requirements (laptop, network, booth mode), limitations, availability (code, licence).

## Chosen claims (2026-11-09: all four groups, each with its caveat)

| Candidate | Source | Strength | Main caveat |
|---|---|---|---|
| Our detectors beat published ones on simulated markets | claims 2, 3, 19 | strong, locked test | not on real tenders |
| On real tenders the published CV screen is as good or better | claims 14, 15 | honest negative | small real samples |
| A cartel agent that learns evades four detectors more than the default cartel | claim 25 | simulated, 60 markets | proxy reward |
| Retraining the regulator cuts that evasion but does not close it (5 seeds, 5x5 grid: 43% after the last update; 8x8 grid: 24%) | claims 26, 27 | repeated over seeds | same initial regulator, grid-dependent |
| The auction rule changes the buyer's price more than the cartel does; first-price-trained detectors false-alarm under price floors | claim 28 | simulated, wide intervals | 20 markets per kind |
| Learning members defect and the cartel does not hold under our payoff assumptions | claim 29 | simulated | assumption-driven |

Note: four groups in four pages is a lot for a demo paper; the system and the experience come first, each claim gets
about two sentences with its number, interval and caveat, and the negative real-data result stays visible.

## Five-minute video script (AAMAS 2026 asked for at most 5 minutes; confirm for 2027)

| Time | Shows | Says (plain language) |
|---|---|---|
| 0:00 | Title card | Who we are, what question: can public bids reveal bid rigging? |
| 0:20 | Open a market, play at 2x | Sealed bids arrive; four detectors' needles move; an alarm stamp lands. |
| 1:10 | Click a detector, "Why this score?" | Which signals pushed the score; this is the score, not proof. |
| 1:50 | "Beat the agent" | You are the cartel: pick inflation and cover gap; six fresh markets; score = overcharge you got away with. |
| 2:40 | "The arms race" | A cartel that learns, a regulator that retrains; evasion falls but does not reach zero; honest markets alarm more. |
| 3:20 | "Be the regulator" | Choose false-alarm level and how many detectors must agree; no setting catches every cartel without false alarms. |
| 4:00 | "Cartel members decide" | Members who can defect do; prices stay near honest under our assumptions. |
| 4:30 | About and limits | Simulated data only; real tenders: published CV screen as good or better; how to run it. |

The video is not recorded. Recording needs a screen recorder and a narrator (the presenting author).

## Reproducibility checklist

- [x] One command per result (`aamas_upgrade/REPRODUCE.md`), seeds recorded, results JSON committed.
- [x] Tests for every component (backend and frontend counts in `aamas_upgrade/README.md`).
- [ ] A licence for the code (none exists yet; decision needed, see `licence_and_data.md`).
- [ ] A fixed software environment file (the project has `requirements.txt`; the frontend has `package-lock.json`; a container is not built).
- [ ] The paper's numbers cross-checked against the JSON files by a second person.
- [ ] A fresh-machine run of `REPRODUCE.md`.

## Decisions only the authors can make

1. ~~Which claims go in the paper~~ (decided: all four groups, table above).
2. Author list, order, affiliations, and who presents in person.
3. Travel and registration (AAMAS 2027 is in-person for the demo presenter), and whether any author is a student.
4. Whether the real-tender tab ships (see `licence_and_data.md`), and whether to email the data authors.
5. The code licence.
6. Whether to name the CV screen's source as Abrantes-Metz et al. (2006), Imhof et al. (2018), or both (see `related_work_checked.md`).
7. Whether the paper is double-blind: the AAMAS 2026 demo track was not; confirm for 2027.
