# EngCalc test suite

Playwright tests that drive the real app (`desktop/dist/index.html`, the same file the portable exe uses) in Microsoft Edge. No browser download is needed.

```powershell
cd "D:\Python Scripts\Calculator\tests"
npm install          # first time only
npm test             # all 430 tests, about 30 s
npm run test:math    # or test:sheet / test:ui
npm run report       # HTML report of the last run
npm run oracle       # regenerate fixtures/oracle.json (Python + SymPy)
```

## Layout

| Folder | What it checks |
|---|---|
| `specs/1-math` | Precedence, decimal comma, float vs exact, functions, matrices, units, ~90 unit conversions against exact SI/NIST definitions (`conversions.spec.js`), tolerances, edge cases, fuzzing, SymPy/Fraction/Decimal oracle, 20 fixture cases (`fixtures/cases.js`) |
| `specs/2-worksheet` | Evaluation order (page → top → left), redefinition, forward references, `:=` / `=` / `==`, cycles, live recompute in the UI |
| `specs/3-ui` | JSON export/import, autosave, SMath `.sm` round trip, Save HTML, editing inside nested parentheses/fractions/exponents, AST round trip, deletion fuzz, moving blocks (live grid/neighbour snap, push-down, edge auto-scroll, arrow-key nudge + undo), navigation (zoom, 1/2-page views, PgUp/PgDn, panning) |
| `helpers/` | `assertions.js` (`expectClose`, `expectQuantity`, `expectEngineError`, `ERR` patterns …), `app.js` (fixtures), `ui.js` (toolbar/editor actions) |

## Known bugs (`test.fail`)

A test marked `test.fail` shows as passed while the bug is still there. Once the bug is fixed, the test fails as "expected to fail", which means you can remove the marker.

1. `max(1,5,-2)` gives 1.5: the decimal-comma heuristic misreads `1,5` when another argument starts with `-`.
2. The same bug breaks `polynomialRoot(-6,11,-6,1)`.
3. `ln(x)` is not defined.
4. SMath's `if(cond, a, b)` is not defined.
5. An undefined variable whose name is a unit (e.g. `b` = bit) is silently read as that unit.
6. A circular definition is reported as "not defined anywhere" instead of as a cycle.
7. `F = 'N` overwrites F with 1 N instead of showing F in newtons.

## Fixed after the unit/conversion tests (v2.2 → next)

- `sqrt(16'mm^2)`, `abs(2'm^2)`: a unit power directly before `)` swallowed the parenthesis, giving a syntax error. `m^(-1)` now works too.
- `nthRoot`, `cbrt` and `^(1/3)` of units with whole dimensions (∛(N·mm/MPa) = ∛mm³) gave a plain number as if the formula were empirical. They now give mm. A true empirical root (∛MPa) still gives a number with a note.
- New units: `rev` (360°), `cal`, `kcal`, `mph`.
- UI tests: Enter followed too quickly by Escape could leave the new empty block on the sheet, which made 2 tests flaky. `helpers/ui.js` → `commitEdit` now waits for the new editor first.

Precision of mathjs's own definitions (tested with a looser tolerance):
- `psi`: relative error 6·10⁻¹¹
- `kip`: 4448.2216 N, relative error 3·10⁻⁹
- `mmHg`: 133.322 Pa instead of 133.322387 Pa, relative error 3·10⁻⁶
