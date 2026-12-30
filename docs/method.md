# How Go Mark works out a mark

## The question
In a 4×100 the runner waiting for the baton starts sprinting when a teammate reaches a piece of tape. Tape too far back and the baton never arrives inside the 30 m zone. Tape too close and the teammate has to slow down. Go Mark looks for the furthest tape that still gets the baton through as often as you asked.

## The model
* **Two times per runner.** The last 25 m gives top speed. The first 26 m from standing then fixes how quickly the runner speeds up, using the usual sprint curve `v(t) = V(1 − e^(−t/τ))`.
* **A levelling-off.** In the zone the waiting runner is still about 13% short of full speed. This one number was fitted to measured handoffs (below).
* **A handoff.** The runners can reach each other when the gap is under about 1.3 m. The pass takes about 0.3 s and has to finish before 30 m.
* **Small errors.** Each handoff is run 3,000 times with run-to-run changes in both speeds, the start, the reach and the pass, plus the error in your stopwatch or video.
* **Each simulated run has one furthest tape that works.** Sorting those gives the exact chance of a miss at every distance.
* **Practice.** Each logged run reweights the simulated runners towards the ones that would have done what yours did (importance sampling over six unknowns, with a check that the sample hasn't collapsed). If practice disagrees strongly with the times you typed, the page says so.
* **Three handoffs together.** The risk you accept is split so the relay is as fast as possible overall, instead of giving each handoff the same share.

## Where the numbers come from
| Setting | Value | Source |
|---|---|---|
| Error in leaving on the tape | 0.10 s in total | 220 filmed relay starts, spread 0.105 s (Sohet 2026) |
| Run-to-run speed | 1% | 0.8 to 1.3% within a session in young sprinters ([study](https://jssm.org/jssm-20-357.xml-Fulltext)) |
| Time to pass | 0.30 s | medians 0.29 s (men) and 0.34 s (women) (Sohet 2026) |
| Reach | 1.3 m | between the 1 m used by Radford & Ward-Smith and the 1.6 m of Zhang & Chu. No youth measurement found |
| Short of full speed in the zone | 13% | fitted to 121 measured handoffs (Sohet 2026) |
| How much pairs differ, error in the times | see `DEFAULTS` in `js/engine.js` | my own estimates |

## Does it behave like real handoffs?
`node pipeline/calibrate.mjs`, with the tape set so the average position matches:

| 121 Belgian under-20 handoffs | Measured | Model |
|---|---|---|
| Time saved per metre later, men | 0.0155 s | 0.0149 s |
| Time saved per metre later, women | 0.0151 s | 0.0168 s |
| Spread of positions, men | 3.4 m | 4.5 m |
| Spread of positions, women | 3.8 m | 5.0 m |

The model spreads handoffs out more than real ones, probably because real runners adjust to each other. That makes its marks a bit too careful. The 13% was fitted to these same handoffs, so this shows the model can fit them. It isn't an independent test.

Two published handoffs give enough times to run through the model:

| | Mark used | Baton changed hands | Model says |
|---|---|---|---|
| High school pair, hand-timed ([SimpliFaster](https://simplifaster.com/articles/calculate-relay-exchange-marks/), with the 0.24 s the article adds to each hand time) | 6.3 m | "after about 20 m" | 24.6 m |
| Belgian pair, p. 11 of Sohet (2026) | about 7.5 m | 26 m | 24 to 26 m |

The Belgian row is a weak check: it comes from the same dataset as the 13%, and the runner's top speed isn't given, so I tried 8.6 to 9.1 m/s.

**The high school row is the most useful, because it shows a miss.** The model expects that handoff too late, so its first Race day mark would be 3.2 m, about 10 ft closer than the mark that worked. Fed one run like the coach described (6.3 m mark, handoff at 20 m), it moves to 4.6 m. After four, 5.7 m, within 2 ft. Those extra runs are the same report repeated, not new data. Treat the first mark as a careful starting point and log practice runs.

## Does it help?
`node pipeline/study.mjs` makes 160 pairs of pretend runners with known true ability, in eight settings: filmed or stopwatch times, and worlds where the model's assumptions are right or wrong. Go Mark only sees the imperfect times and what a coach would see in practice. **These are simulations, not real teams.**

* The common formula (Ecker's) missed 8 to 30% of handoffs. Go Mark, asked for 1.35% per handoff, missed 0.3 to 3.1%. It missed more than it promised when starts were sloppier or receivers faster than it assumes.
* The formula isn't meant to be used without practice, so the fair rival is the formula with a safety margin, picked with hindsight so it misses exactly as often as Go Mark.
  * **No practice runs:** nearly a tie, 0.01 to 0.13 s per relay.
  * **Four or eight practice runs:** Go Mark was 0.05 to 0.56 s per relay faster at the same risk. In the standard setting with four runs, 0.15 s (filmed) and 0.43 s (stopwatch).

## What is a tenth worth?
* `data/championship_relays.csv`: 893 Olympic and World Championship 4×100 runs, 2000 to 2025, from Wikipedia. 119 (13%) were disqualified or didn't finish. Not all are handoff mistakes. Of 31 disqualifications with a reason given, 20 were passes outside the zone. Doping cases are counted as finishes.
* `data/high_school_relays.csv`: 1,886 state-meet runs from Kentucky, Wisconsin and Minnesota, chosen because their results were easy to read by program. 72 (3.8%) failed, almost always without a stated reason. No athlete names are kept.
* In those state meets, 42% of teams would have gained at least one place by running 0.1 s faster, and 77% with 0.3 s (all other times unchanged).

## Limits
* Not yet tested with a real team.
* Assumes a dry track, full-speed runs and one runner who leaves on time as best they can. It can't see dropped batons, wind, bends or tired legs.
* The measured handoffs come from trained under-20 athletes. Younger or newer runners may vary more, so log practice runs and use the careful setting.
* A mark from any calculator is a starting point. Try it in practice first.

## Earlier work this builds on
* Karlsson & Lunander (2024) weigh race time against disqualification risk in relays: [doi](https://doi.org/10.1177/17479541231219969)
* Sohet (2026), timed relay practice in Belgium, CC BY 4.0: [doi](https://doi.org/10.5281/zenodo.24403093). `data/belgian_u20_digitised.json` was read off its charts by program.
* Radford & Ward-Smith (2003) and Zhang & Chu (2000) on the physics of the exchange
* Tom Ecker's go-mark formula, and coaches' spreadsheets built on it
