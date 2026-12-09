"""
Reference values for the EngCalc oracle tests, computed independently of the app with
SymPy / mpmath (40 significant digits), fractions.Fraction (exact) and decimal.Decimal.

Writes fixtures/oracle.json:
  functions   app expression vs SymPy value (trig, logs, roots, gamma, hyperbolics …)
  exact       rational arithmetic, exact Fraction result
  decimal     decimal-literal sums where binary floating point is inexact (Decimal result)
  units       conversions with exact SI definitions (NIST SP 811)
  matrices    det / inverse / solve with exact rationals (SymPy Matrix)
  fuzz        seeded random arithmetic expressions (precedence, unary minus, chained powers)

Usage: python oracle/oracle.py [out.json]
"""
import json
import random
import sys
from decimal import Decimal, getcontext
from fractions import Fraction
from pathlib import Path

import sympy as sp

DIGITS = 40
getcontext().prec = 50


def num(expr):
    """SymPy expression -> float via a 40-digit evaluation (correctly rounded to double)."""
    return float(sp.N(expr, DIGITS))


x = sp.Symbol("x")

# ---------- functions: (app syntax, sympy expression) ----------
FUNCTIONS = [
    ("sqrt(2)", sp.sqrt(2)),
    ("cbrt(27)", sp.Integer(3)),
    ("2^0.5", sp.sqrt(2)),
    ("exp(1)", sp.E),
    ("e^2", sp.E ** 2),
    ("pi", sp.pi),
    ("sin(1)", sp.sin(1)),
    ("cos(pi/7)", sp.cos(sp.pi / 7)),
    ("tan(0.5)", sp.tan(sp.Rational(1, 2))),
    ("sin(30 deg)", sp.Rational(1, 2)),
    ("cos(45 deg)", sp.sqrt(2) / 2),
    ("asin(0.5)", sp.pi / 6),
    ("acos(-1)", sp.pi),
    ("atan(1)", sp.pi / 4),
    ("atan2(1, -1)", 3 * sp.pi / 4),
    ("sinh(1)", sp.sinh(1)),
    ("cosh(1)", sp.cosh(1)),
    ("tanh(0.3)", sp.tanh(sp.Rational(3, 10))),
    ("log(10)", sp.log(10)),
    ("log10(2)", sp.log(2, 10)),
    ("log(8, 2)", sp.Integer(3)),
    ("log2(1024)", sp.Integer(10)),
    ("log(1e-10)", sp.log(sp.Rational(1, 10**10))),
    ("exp(-50)", sp.exp(-50)),
    ("gamma(0.5)", sp.sqrt(sp.pi)),
    ("gamma(5)", sp.Integer(24)),
    ("10!", sp.factorial(10)),
    ("20!", sp.factorial(20)),
    ("nthRoot(32, 5)", sp.Integer(2)),
    ("hypot(3, 4)", sp.Integer(5)),
    ("abs(-7.25)", sp.Rational(29, 4)),
    ("3*2^3 - 2*2 + 1", sp.Integer(21)),
    ("(1 + 1/1000)^1000", (1 + sp.Rational(1, 1000)) ** 1000),
    ("1e10 + 1 - 1e10", sp.Integer(1)),
]

# ---------- exact rational arithmetic ----------
EXACT = [
    ("1/3 + 1/6", Fraction(1, 2)),
    ("2/3 - 3/4", Fraction(-1, 12)),
    ("(1/7) * 7", Fraction(1)),
    ("1/3 * 3", Fraction(1)),
    ("(2/3)^3", Fraction(8, 27)),
    ("1/(1/2 + 1/3)", Fraction(6, 5)),
    ("((1/2)/(1/4))/(1/8)", Fraction(16)),
    ("355/113 - 22/7", Fraction(355, 113) - Fraction(22, 7)),
    ("2^-3", Fraction(1, 8)),
    ("(-2)^-3", Fraction(-1, 8)),
]

# ---------- decimal literals (inexact in binary) ----------
DECIMAL = [
    ("0.1 + 0.2", Decimal("0.1") + Decimal("0.2")),
    ("0.1 * 3", Decimal("0.1") * 3),
    ("1.1 * 1.1", Decimal("1.1") * Decimal("1.1")),
    ("0.3 - 0.1", Decimal("0.3") - Decimal("0.1")),
    ("1 - 0.9", Decimal(1) - Decimal("0.9")),
    ("123.456 * 1000", Decimal("123.456") * 1000),
    ("4.35 * 100", Decimal("4.35") * 100),
    ("1,15 + 2,35", Decimal("1.15") + Decimal("2.35")),   # Polish decimal comma
]

# ---------- units: (app expression, value in the target unit) ----------
INCH = Fraction(254, 10000)            # m, exact
LB = Fraction(45359237, 100000000)     # kg, exact
G0 = Fraction(980665, 100000)          # m/s^2, exact
LBF = LB * G0                          # N
UNITS = [
    ("1 inch to mm", Fraction(254, 10), "mm"),
    ("1 ft to m", INCH * 12, "m"),
    ("1 mile to km", INCH * 12 * 5280 / 1000, "km"),
    ("1 lbf to N", LBF, "N"),
    ("1 psi to kPa", LBF / (INCH ** 2) / 1000, "kPa"),
    ("1 kWh to MJ", Fraction(36, 10), "MJ"),
    ("1 bar to MPa", Fraction(1, 10), "MPa"),
    ("100 km/h to m/s", Fraction(100000, 3600), "m/s"),
    ("1 N*m to J", Fraction(1), "J"),
    ("1 kN/mm^2 to GPa", Fraction(1), "GPa"),
    ("1 MPa*m^2 to kN", Fraction(1000), "kN"),
    ("2.5 t*9.80665 m/s^2 to kN", Fraction(25, 10) * 1000 * G0 / 1000, "kN"),
    ("1 kW*1 h to kJ", Fraction(3600), "kJ"),
    ("360 deg to rad", None, "rad"),     # 2*pi, irrational: filled below
    ("1 rpm to rad/s", None, "rad/s"),   # 2*pi/60
    ("1 atm to kPa", Fraction(101325, 1000), "kPa"),
    ("1 lb to kg", LB, "kg"),
    ("1 hp to W", None, "W"),            # mechanical horsepower: 550 ft*lbf/s
]
IRRATIONAL_UNITS = {
    "360 deg to rad": 2 * sp.pi,
    "1 rpm to rad/s": 2 * sp.pi / 60,
    "1 hp to W": sp.Rational(550) * sp.Rational(INCH.numerator * 12, INCH.denominator)
    * sp.Rational(LBF.numerator, LBF.denominator),
}

# ---------- matrices (exact) ----------
MATRICES = [
    [[4, 7], [2, 6]],
    [[2, -1, 0], [-1, 2, -1], [0, -1, 2]],
    [[1, 2, 3], [0, 1, 4], [5, 6, 0]],
    [[3, 0, 2, -1], [1, 2, 0, -2], [4, 0, 6, -3], [5, 0, 2, 0]],
]


def fmt_matrix(m):
    return "[" + "; ".join(", ".join(str(v) for v in row) for row in m) + "]"


def to_floats(M):
    return [[float(v) for v in row] for row in M.tolist()]


# ---------- fuzz: random arithmetic with an exact Fraction oracle ----------
def fuzz_cases(n=250, seed=20261209):
    rnd = random.Random(seed)

    def gen(depth):
        if depth <= 0 or rnd.random() < 0.12:
            return str(rnd.randint(0, 9))
        kind = rnd.choice(["+", "-", "*", "/", "^", "^^", "neg", "paren", "+", "*"])
        if kind == "neg":
            s = gen(depth - 1)
            return f"-({s})" if s.startswith("-") or " " in s else f"-{s}"
        if kind == "paren":
            return f"({gen(depth - 1)})"
        if kind == "^":                       # power of a digit, exponent may be negative
            e = rnd.randint(-2, 3)
            return f"{rnd.randint(0, 9)}^{f'({e})' if e < 0 else e}"
        if kind == "^^":                      # chained power: right-associative
            return f"{rnd.randint(1, 3)}^{rnd.randint(0, 2)}^{rnd.randint(0, 2)}"
        return f"{gen(depth - 1)} {kind} {gen(depth - 1)}"

    def ref(expr):
        # Same precedence as the app: ^ binds tighter than unary minus and is right-associative.
        return _eval_fraction(expr.replace("^", "**"))

    out = []
    while len(out) < n:
        try:
            s = gen(rnd.randint(3, 5))
            if len(s) < 9:
                continue
            v = ref(s)
        except ZeroDivisionError:
            continue
        if abs(v) > 10**12 or v.denominator > 10**12:
            continue
        out.append({"expr": s, "exact": f"{v.numerator}/{v.denominator}", "value": float(v)})
    return out


def _eval_fraction(py):
    """Evaluate an integer expression exactly by turning every literal into a Fraction."""
    import ast

    tree = ast.parse(py, mode="eval")

    def ev(n):
        if isinstance(n, ast.Expression):
            return ev(n.body)
        if isinstance(n, ast.Constant):
            return Fraction(n.value)
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub):
            return -ev(n.operand)
        if isinstance(n, ast.BinOp):
            a, b = ev(n.left), ev(n.right)
            if isinstance(n.op, ast.Add):
                return a + b
            if isinstance(n.op, ast.Sub):
                return a - b
            if isinstance(n.op, ast.Mult):
                return a * b
            if isinstance(n.op, ast.Div):
                if b == 0:
                    raise ZeroDivisionError
                return a / b
            if isinstance(n.op, ast.Pow):
                if b.denominator != 1:
                    raise ZeroDivisionError
                if a == 0 and b <= 0:
                    raise ZeroDivisionError
                return a ** int(b)
        raise ValueError(ast.dump(n))

    return ev(tree)


def main():
    out_path = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent / "fixtures" / "oracle.json")
    data = {
        "generator": f"oracle.py, sympy {sp.__version__}",
        "functions": [{"expr": e, "value": num(v)} for e, v in FUNCTIONS],
        "exact": [{"expr": e, "exact": f"{v.numerator}/{v.denominator}", "value": float(v)} for e, v in EXACT],
        "decimal": [{"expr": e, "decimal": str(v), "value": float(v)} for e, v in DECIMAL],
        "units": [
            {"expr": e, "unit": u, "value": float(v) if v is not None else num(IRRATIONAL_UNITS[e])}
            for e, v, u in UNITS
        ],
        "matrices": [],
        "fuzz": fuzz_cases(),
    }
    for m in MATRICES:
        M = sp.Matrix(m)
        b = sp.Matrix(list(range(1, len(m) + 1)))
        data["matrices"].append({
            "matrix": fmt_matrix(m),
            "det": float(M.det()),
            "inv": to_floats(M.inv()),
            "rhs": fmt_matrix([[v] for v in range(1, len(m) + 1)]),
            "solve": [float(v) for v in M.LUsolve(b)],
        })
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, indent=1))
    print(f"[oracle] {out_path.name}: {sum(len(v) for v in data.values() if isinstance(v, list))} reference values")


if __name__ == "__main__":
    main()
