"""Compute a single potential sale per card, shared by all applicable sectors."""
from decimal import Decimal, ROUND_HALF_UP
import re


def sectors(values):
    unique = {}
    for value in values:
        label = " ".join(value.split())
        if label:
            unique.setdefault(label.casefold(), label)
    return list(unique.values())


def valuation(sale, texts, record):
    def unknown(reason):
        return {"kind": "unknown", "reason": reason}

    reason = sale.get("reason", "").strip()
    kind = sale.get("kind")
    if kind == "unknown":
        return unknown(reason or "Fiyatlandırma için veri yetersiz.")
    quote = " ".join((sale.get("quote") or "").split())
    if not quote or not any(quote in " ".join(t.split()) for t in texts):
        return unknown("Fiyat veya miktar alıntısı ilan metninde bulunamadı.")
    if not reason or sale.get("period") not in ("one_off", "monthly", "annual", "contract"):
        return unknown("Tahminin gerekçesi veya dönemi eksik.")
    amounts = [sale.get("low"), sale.get("high")]
    if kind in ("estimate", "scenario"):
        amounts.append(sale.get("quantity"))
    if not all(type(n) in (float, int) and 0 < n < 10**15 for n in amounts):
        return unknown("Birim fiyat, tutar veya miktar eksik.")
    if kind == "scenario":
        factors = [sale.get("units_min"), sale.get("units_max")]
        if (not all(type(x) in (int, float) and 0 < x < 10**9 for x in factors)
                or factors[0] > factors[1]
                or not all((sale.get(k) or "").strip() for k in ("driver", "unit"))):
            return unknown("Hacim veya tüketim katsayısı doğrulanamadı.")
    low, high, *quantity = map(lambda n: Decimal(str(n)), amounts)
    if high < low:
        return unknown("Tutar aralığı tutarsız.")
    numeric = r"[0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?"
    if kind == "quoted":
        values = {Decimal(n.replace(",", "")) for n in re.findall(
            rf"(?:£|GBP)\s*({numeric})(?!\d|[.,]\d|\s*(?:million|billion|thousand|[mk])\b)", quote, re.I)}
        if not {low, high} <= values:
            return unknown("Alt alım bedeli GBP olarak doğrulanamadı.")
    elif kind in ("estimate", "scenario"):
        # Exclude currency amounts and common non-volume fields from quantity evidence.
        masked = re.sub(rf"(?:£|GBP|USD|EUR|[$€]|CPV)\s*{numeric}", " ", quote, flags=re.I)
        masked = re.sub(rf"{numeric}\s*(?:%|years?\b|months?\b|GBP\b)", " ", masked, flags=re.I)
        units = {Decimal(n.replace(",", "")) for n in re.findall(numeric, masked)}
        if quantity[0] not in units:
            return unknown("Miktar alıntıdaki sayılarla eşleşmedi.")
        low, high = low * quantity[0], high * quantity[0]
        if kind == "scenario":
            low *= Decimal(str(factors[0]))
            high *= Decimal(str(factors[1]))
        if high > 10**15 or low < Decimal("0.005"):
            return unknown("Hesaplanan aralık doğrulanamadı.")
    else:
        return unknown("Hesap yöntemi tanınmadı.")
    ceilings = [Decimal(str(v)) for section in ("awards", "contracts")
                for item in record.get(section) or [] for price in [item.get("value") or {}]
                if price.get("currency") == "GBP"
                for v in [price.get("amount"), price.get("amountGross")]
                if isinstance(v, (int, float)) and v > 0]
    if ceilings and (low in ceilings or high in ceilings or high >= max(ceilings)):
        return unknown("Satış tutarı ana sözleşme değerinden ayrıştırılamadı.")
    def rounded(value):
        return float(value.quantize(Decimal(".01"), rounding=ROUND_HALF_UP))
    return sale | {"min_gbp": rounded(low), "max_gbp": rounded(high)}
