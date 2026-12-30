# Go Mark

**Where to put the tape for a 4×100 handoff.** [Open it](https://vrun-systems26.github.io/go-mark/)

![Two relay runners at the handoff, with the answer "22 ft 1 in" and a view of the lane from above](docs/go-mark.jpg)

In a 4×100 relay, the runner waiting for the baton starts sprinting when a teammate hits a piece of tape. Put it too far back and the baton never gets there. Put it too close and you lose time. Many teams find the spot by trial and error.

Go Mark asks for two sprint times per runner and answers in feet, inches and shoe lengths.

* **Runner times.** Type them in, or time a phone video frame by frame. The video never leaves your device.
* **The lane.** 100 simulated handoffs land on it. Drag the tape and watch what happens.
* **Risk.** Choose how safe to play it. Go Mark splits the risk across all three handoffs.
* **Practice runs.** Tap where the baton changed hands, and the mark moves to fit those two runners.
* **Take it to the track.** A card with all three marks to print.

## Run it
There is nothing to install and no server. Node 20 or later runs the tests.

```
npm start      # http://localhost:8080
npm test
```

## How well it works
In simulated teams with four practice runs logged, marks from Go Mark made a relay 0.15 s faster than the usual formula with a safety margin, at the same risk. With no practice runs the two were about even. On the one real high school handoff I found with published times, its first mark was 10 ft too close, and practice runs closed most of that gap. It hasn't been tested with a real team yet. The sources, checks and limits are in [docs/method.md](docs/method.md).

## What's inside
| | |
|---|---|
| `js/engine.js` | handoff model, practice learning, relay planning |
| `js/scene.js`, `shaders.js`, `pose.js` | the track and runners, in plain WebGL2 with no libraries |
| `pipeline/` | builds the data, the studies, the runner and the stadium picture |
| `data/` | results used on the page |

## Credits
Code is [MIT](LICENSE). Relay results come from Wikipedia ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), so `data/championship_relays.csv` is shared under the same licence. Measured handoffs are from Sohet (2026), [CC BY 4.0](https://doi.org/10.5281/zenodo.24403093). State-meet results link to their public pages. The typeface is [Barlow](https://github.com/jpt/barlow) (OFL).
