# MekCalc

A mechanical-engineering calculator in the style of SMath Studio / Mathcad. You place math, text,
heading and plot blocks anywhere on a grid sheet, and they evaluate top-to-bottom with full unit support.

- **Single file:** `mech-calc.html` runs in any modern browser (mathjs 13.2 + KaTeX 0.16 from a CDN).
- **Desktop app:** a small Tauri 2 shell for Windows (`desktop/`). Libraries and fonts are inlined, so it works offline. It is portable: the sheet and settings live in a folder next to the `.exe`.

**Online:** [calculator](https://jumpfly21.github.io/MekCalc/kalkulator.html) · [instrukcja po polsku](https://jumpfly21.github.io/MekCalc/) · [example](https://jumpfly21.github.io/MekCalc/przyklad.html)

## Features

- **Assignment and display:** `:=` assigns and `=` shows a result. Dot subscripts work (`sigma.max` → σ<sub>max</sub>), and so does SMath-style chaining (`M.0 = K*N/n = 'N*m`).
- **Units:** apostrophe or space syntax (`15'kN`, `7,5 kW`, `1'min 14's`). Use `to` or `= 'unit` to convert, and you get clear unit-mismatch messages. Roots and powers keep their units (`∛(N·mm/MPa)` → mm).
- **Polish keyboard friendly:** decimal comma outside function calls, `;` as the argument separator, and NumpadDecimal handling.
- **Functions:** user functions, `solve` (equations inline or in their own blocks above `a, b := solve() =`), range sums and products, matrices, tolerances and ISO 286 fits (`fit(50'mm, "H7/g6")`), and x–y plots.
- **Find values:** a block that tries lists or ranges of inputs (`z.1 = 20..45`, `m.n = 2; 2,5; 3'mm`), recalculates the sheet and lists the combinations whose results fall in the range you want. Values that belong together, such as the strengths and hardness of a material, change as a set. One click writes a row into the sheet.
- **Checks and tools:** `if(σ <= k; "OK"; "NOK") =` shows OK in green or NOK in red. Click a result to show it in another unit. The palette has templates (beam, shaft, bolt, fillet weld, cross-sections) and material constants, and names defined above are suggested while you type.
- **Share and fold:** a link holds the whole sheet (compressed, nothing uploaded) and opens it in the online version. Sections fold under their heading; folded blocks are still calculated and printed.
- **SMath Studio interop:** import and export of `.sm` worksheets, with equations, units, text, headings, plots and layout.
- **Sheet and pages:** A4/A3/Letter page grid, page order, and print or PDF in a white report layout. Save HTML gives one self-contained file.
- **Views:** 1 page (standard, fitted top to bottom), 2 pages side by side, or a free canvas. Pages are centred and fitted to the window width or height, and move side by side when you switch to 2 pages. Zoom with Ctrl+wheel, pan with the middle mouse button or Space+drag, and move between pages with PgUp/PgDn.
- **Editing:** Tab goes to the next block on the row, then down to the next row, and stays on the current page. dragging snaps to the grid and to neighbouring blocks. Highlight with Shift+drag, nudge with the arrow keys, and Tidy lays blocks out in rows and columns. Undo is available.
- **English or Polish:** the interface follows the browser language; the EN / PL tag under the name switches it and remembers the choice. Formulas are the same in both.
- **Themes:** Dark (default), Night (low blue), Light and Auto, plus a brightness slider.

## Run

Open `mech-calc.html` in a browser, or use the online version.

The online version is the `docs/` folder (GitHub Pages). To update it: `node desktop/build-frontend.mjs && node docs/build.mjs`.

## Build the desktop app (Windows)

Requirements: Node.js 18+, Rust 1.87+, and the WebView2 runtime (built into Windows 10/11).

```
cd desktop
npm install
npm run build        # → desktop/src-tauri/target/release/engcalc.exe
```

`node build-frontend.mjs` alone builds `desktop/dist/index.html`. That is the offline single file the tests use. It downloads mathjs and KaTeX once into `desktop/vendor/`.

## Tests

```
cd desktop && node build-frontend.mjs && cd ../tests
npm install
npx playwright install msedge   # or use the installed Edge
npm test                        # Playwright: math, units/conversions, worksheet order, UI
node scripts/selftest.mjs       # in-app self-test (EngCalc.selfTest())
```

See [tests/README.md](tests/README.md) for what is covered.

## Notes

- The JavaScript API (`window.EngCalc`) and the sheet file format id (`"app": "EngCalc"`) keep their original names, so existing sheets still open.
- Versions follow [Semantic Versioning](https://semver.org).
- Sheets with a Find block need version 1.3.0 or newer; older versions leave that block out. Sets of linked values (materials) need 1.4.0. `ln`, `tg`, `arctg` and `if(condition; a; b)` need 1.5.0. Folded sections and share links need 1.6.0.
- Version 1.0.0 is the first release under the MekCalc name.

## License

[MIT](LICENSE). The app uses [math.js](https://mathjs.org) (Apache-2.0) and [KaTeX](https://katex.org) (MIT), which keep their own licenses.
