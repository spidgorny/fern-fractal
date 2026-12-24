# Fern Lab

An interactive introduction to the **Barnsley fern**. The requested name
“threadfern” could not be identified, so this demo assumes it refers to the
Barnsley fern; the intended fractal may be different.

## Run

With Node.js and Python 3 installed, run:

```sh
cd /Users/depidsvy/dev/2026/fern-fractal
npm install
npm run build
python3 -m http.server 8000
```

Open <http://localhost:8000>. Re-run `npm run build` after changing TypeScript.
It starts paused with 8,000 points; Reset clears the plot and returns to (0, 0).
Step once pauses and advances one point. Add points pauses and adds the
specified number. Play runs until paused or the 200,000-point limit is reached.

The four standard Barnsley affine maps are selected with probabilities
1%, 85%, 7%, and 7% by default. Expand a rule to adjust all six coefficients
and its relative selection weight. Weights are normalized to probabilities;
at least one must remain positive. Each adjustment pauses and redraws 8,000
points from the current seed. Restore original rules to undo all adjustments.
The optional original overlay uses the same seed. The recent path connects
the last 12 iterations and marks the latest point; it is not a zoom or a
fractal branch. A seeded pseudorandom generator makes a sequence
repeatable: Apply & reset starts again with the entered unsigned 32-bit seed.
The fitted view expands automatically if adjusted points leave the original bounds.
Pinch on the plot with a trackpad to zoom at the cursor, and drag to pan.
Zoom buttons and Fit view are also available. When the plot is focused,
use `+`/`-` to zoom, arrow keys to pan, and `0` to fit. Zoom magnifies the
finite sample; add more points to make it denser.
Displayed point coordinates are rounded; the simulation uses full precision.
The finite point plot illustrates self-similarity, rather than proving it.

## Test

Run `npm test` to build and run the mathematical tests.

## GitHub Pages

Push this project to GitHub and select **Settings → Pages → Build and
deployment → Source → GitHub Actions**. The Pages workflow tests and builds
the app on pushes to the repository's default branch, and can also be run
manually from the Actions tab. The resulting site is deployed to GitHub Pages.
