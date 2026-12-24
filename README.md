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
1%, 85%, 7%, and 7%. A seeded pseudorandom generator makes a sequence
repeatable: Apply & reset starts again with the entered unsigned 32-bit seed.
Displayed point coordinates are rounded; the simulation uses full precision.
The finite point plot illustrates self-similarity, rather than proving it.

## Test

Run `npm test` to build and run the mathematical tests.
