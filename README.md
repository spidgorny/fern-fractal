# Fern Lab

An interactive introduction to the **Barnsley fern**. The requested name
“threadfern” could not be identified, so this demo assumes it refers to the
Barnsley fern; the intended fractal may be different.

## Run

From this directory, run:

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>. The app has no dependencies or build step.
It starts paused with 8,000 points; Reset clears the plot and returns to (0, 0).
Step once pauses and advances one point. Add points pauses and adds the
specified number. Play runs until paused or the 200,000-point limit is reached.

The four standard Barnsley affine maps are selected with probabilities
1%, 85%, 7%, and 7%. A seeded pseudorandom generator makes a sequence
repeatable: Apply & reset starts again with the entered unsigned 32-bit seed.
Displayed point coordinates are rounded; the simulation uses full precision.
The finite point plot illustrates self-similarity, rather than proving it.

## Test

With Node.js installed, run `npm test`. No package installation is required.
