"""Pure-Python liquidation computation (no Django imports, so it is easy to unit-test).
Mirrors the Maptech Liquidation Form breakdown section."""
from decimal import Decimal, ROUND_HALF_UP

_ONES = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN",
         "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN",
         "EIGHTEEN", "NINETEEN"]
_TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"]
_SCALES = [(10**9, "BILLION"), (10**6, "MILLION"), (10**3, "THOUSAND")]


def _below_1000(n: int) -> str:
    parts = []
    if n >= 100:
        parts.append(_ONES[n // 100] + " HUNDRED")
        n %= 100
    if n >= 20:
        word = _TENS[n // 10]
        if n % 10:
            word += "-" + _ONES[n % 10]
        parts.append(word)
    elif n:
        parts.append(_ONES[n])
    return " ".join(parts)


def number_to_words(n: int) -> str:
    if n == 0:
        return "ZERO"
    parts = []
    for size, name in _SCALES:
        if n >= size:
            parts.append(_below_1000(n // size) + " " + name)
            n %= size
    if n:
        parts.append(_below_1000(n))
    return " ".join(parts)


def amount_in_words(amount) -> str:
    """345 -> 'THREE HUNDRED FORTY-FIVE PESOS ONLY'; 345.5 -> '... PESOS AND 50/100 ONLY'."""
    amount = Decimal(amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    pesos = int(amount)
    centavos = int((amount - pesos) * 100)
    text = number_to_words(pesos) + (" PESO" if pesos == 1 else " PESOS")
    if centavos:
        text += f" AND {centavos:02d}/100"
    return text + " ONLY"


def compute_breakdown(disbursed_amount, expense_amounts):
    """Return the form's breakdown. Exactly one of returned/reimbursed is non-zero (or neither)."""
    q = Decimal("0.01")
    disbursed = Decimal(disbursed_amount or 0).quantize(q)
    total = sum((Decimal(a or 0) for a in expense_amounts), Decimal("0")).quantize(q)
    returned = (disbursed - total) if disbursed > total else Decimal("0.00")
    reimbursed = (total - disbursed) if total > disbursed else Decimal("0.00")
    settlement = returned or reimbursed
    return {
        "disbursed_amount": disbursed,
        "total_expense": total,
        "amount_returned": returned.quantize(q),
        "amount_to_be_reimbursed": reimbursed.quantize(q),
        "total_expense_in_words": amount_in_words(total),
        "settlement_in_words": amount_in_words(settlement),
    }
