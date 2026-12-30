"""Reproduce the verified 2010–2024 world food/population series (stdlib only)."""

from __future__ import annotations

import calendar
import csv
import gzip
import hashlib
import io
import json
import zipfile
from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

FAO_SHA = "6ffba564f0959fceb6218bb5b173cb010a6f84c8313a25270510fb64b480b16b"
UN_SHA = "286ac36bb1415e2e1ade03acfef0a29f0e4c087e2f78e38c48f50c5df89082bc"
UN_NOTES_SHA = "c6063ba18b23e899c02bb7f9c78b6e410f25b30cb9d40b66eda032e1127bea49"
UN_UPDATE_SHA = "1c1672d2e1f2cf589f10b83e07269bf0cd0977217365d6c8e93041d90215e8dc"
FAO_DATA = "FoodBalanceSheets_E_All_Data_(Normalized).csv"
FAO_URL = "https://bulks-faostat.fao.org/production/FoodBalanceSheets_E_All_Data_(Normalized).zip"
UN_BASE = "https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/"
UN_URL = UN_BASE + "WPP2024_Demographic_Indicators_Medium.csv.gz"
UN_NOTES_URL = UN_BASE + "WPP2024_Demographic_Indicators_notes.csv"
UN_UPDATE_URL = "https://population.un.org/wpp/assets/Files/WPP2024_Release-Note-rev1.pdf"
FAO_RELEASE = "https://www.fao.org/statistics/highlights-archive/highlights-detail/food-balance-sheets-2010-2024/en"
FAO_TERMS = "https://www.fao.org/contact-us/terms/db-terms-of-use/"
UN_SUMMARY = "https://population.un.org/wpp/assets/Files/WPP2024_Summary-of-Results.pdf"

D = Decimal
FOOD_YEARS = range(2010, 2025)
UN_YEARS = range(1950, 2101)
BASE_YEAR = 2010
FAO_COLUMNS = [
    "Area Code", "Area Code (M49)", "Area", "Item Code", "Item Code (FBS)",
    "Item", "Element Code", "Element", "Year Code", "Year", "Unit", "Value",
    "Flag", "Note",
]
UN_COLUMNS = [
    "LocID", "Location", "VarID", "Variant", "Time", "TPopulation1Jan",
    "TPopulation1July", "Births", "Deaths", "NatChange", "PopChange",
]
FAO_EXPECTED = {
    "511": ("2501", "Population", "Total Population - Both sexes", "1000 No", "X"),
    "661": ("2901", "Grand Total", "Food supply (kcal)", "million Kcal", "E"),
    "664": ("2901", "Grand Total", "Food supply (kcal/capita/day)", "kcal/cap/d", "E"),
}


def verify(path: Path, expected_sha: str, max_bytes: int) -> None:
    if not 0 < path.stat().st_size <= max_bytes:
        raise ValueError(f"Unexpected size: {path.name}")
    sha = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1048576), b""):
            sha.update(chunk)
    if sha.hexdigest() != expected_sha:
        raise ValueError(f"Unexpected edition/hash: {path.name}")


def finite_positive(raw: str) -> Decimal:
    value = D(raw)
    if not value.is_finite() or value <= 0:
        raise ValueError("Expected a finite positive numeric source value")
    return value


def read_fao(path: Path) -> list[dict[str, str]]:
    verify(path, FAO_SHA, 64_000_000)
    selected = []
    count = 0
    with zipfile.ZipFile(path) as archive:
        info = archive.getinfo(FAO_DATA)
        if info.file_size != 695_464_818 or info.file_size / info.compress_size > 20:
            raise ValueError("Unexpected FAO archive content or compression ratio")
        with io.TextIOWrapper(archive.open(info), encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            if reader.fieldnames != FAO_COLUMNS:
                raise ValueError("Unexpected FAO CSV fields")
            for row in reader:
                count += 1
                if count > 5_337_205:
                    raise ValueError("FAO row cap exceeded")
                if (
                    row["Area Code"] == "5000"
                    and row["Item Code"] in ("2501", "2901")
                    and row["Element Code"] in FAO_EXPECTED
                ):
                    selected.append(row)
    if count != 5_337_205:
        raise ValueError(f"Unexpected FAO full row count: {count}")
    validate_fao(selected)
    return selected


def validate_fao(rows: list[dict[str, str]]) -> dict[int, dict[str, Decimal]]:
    by_year: dict[int, dict[str, Decimal]] = {}
    for row in rows:
        year, code = int(row["Year"]), row["Element Code"]
        if row["Area Code"] != "5000" or row["Area Code (M49)"] != "'001" or row["Area"] != "World":
            raise ValueError("Unexpected FAO geographic aggregate")
        if year not in FOOD_YEARS or row["Year Code"] != str(year) or code not in FAO_EXPECTED:
            raise ValueError("Unexpected FAO year or element")
        item, label, element, unit, flag = FAO_EXPECTED[code]
        if (
            row["Item Code"], row["Item"], row["Element"], row["Unit"], row["Flag"]
        ) != (item, label, element, unit, flag):
            raise ValueError("FAO source code/unit/flag mismatch; do not substitute data")
        if code in by_year.setdefault(year, {}):
            raise ValueError("Duplicate FAO world/year/element")
        by_year[year][code] = finite_positive(row["Value"])
    if set(by_year) != set(FOOD_YEARS) or any(set(e) != set(FAO_EXPECTED) for e in by_year.values()):
        raise ValueError("FAO world series not complete")
    # Cross-check the source's published annual energy independently with its
    # own denominator (X; private evidence only). Never reconstruct food total
    # with a different population series. This edition uses a 365-day convention,
    # even for leap years, as shown by the supplied values and rounding.
    for values in by_year.values():
        total_kcal = values["661"] * D(1000000)
        reference = values["511"] * D(1000) * values["664"] * D(365)
        if abs(total_kcal / reference - 1) > D("0.00001"):
            raise ValueError("FAO published annual vs per-capita magnitude mismatch")
    return by_year


def read_un(path: Path, notes: Path) -> list[dict[str, str]]:
    verify(path, UN_SHA, 20_000_000)
    verify(notes, UN_NOTES_SHA, 1_000_000)
    with notes.open(encoding="utf-8-sig", newline="") as f:
        metadata = {r["Indicator"]: r for r in csv.DictReader(f)}
    for key in ("TPopulation1July", "Births", "Deaths", "NatChange"):
        if metadata[key]["Unit"] != "thousands":
            raise ValueError(f"Unexpected UN unit: {key}")
    selected, count = [], 0
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if not set(UN_COLUMNS).issubset(reader.fieldnames or []):
            raise ValueError("Unexpected UN CSV fields")
        for row in reader:
            count += 1
            if count > 84_360:
                raise ValueError("UN row cap exceeded")
            if row["LocID"] == "900":
                selected.append({k: row[k] for k in UN_COLUMNS})
    if count != 84_360:
        raise ValueError(f"Unexpected UN full row count: {count}")
    validate_un(selected)
    return selected


def validate_un(rows: list[dict[str, str]]) -> dict[int, dict[str, Decimal]]:
    by_year = {}
    sentinel_seen = False
    for row in rows:
        if (row["LocID"], row["Location"], row["VarID"], row["Variant"]) != ("900", "World", "2", "Medium"):
            raise ValueError("Unexpected UN global aggregate/variant")
        year = int(row["Time"])
        if year == 2101:
            if sentinel_seen or any(row[k] for k in ("TPopulation1July", "Births", "Deaths", "NatChange", "PopChange")):
                raise ValueError("Unexpected 2101 partial record")
            sentinel_seen = True
            continue
        if year not in UN_YEARS or year in by_year:
            raise ValueError("Unexpected or duplicate UN year")
        row_values = {
            "population": finite_positive(row["TPopulation1July"]) * D(1000),
            "births": finite_positive(row["Births"]) * D(1000),
            "deaths": finite_positive(row["Deaths"]) * D(1000),
            "natural_change": D(row["NatChange"]) * D(1000),
        }
        if any(not value.is_finite() or value != value.to_integral_value() for value in row_values.values()):
            raise ValueError("Unexpected UN quantities after thousand-to-person conversion")
        # UN independently rounds births/deaths/natural change; allow two persons.
        if abs(row_values["births"] - row_values["deaths"] - row_values["natural_change"]) > 2:
            raise ValueError("UN births/deaths/natural change magnitude mismatch")
        by_year[year] = row_values
    if set(by_year) != set(UN_YEARS) or not sentinel_seen:
        raise ValueError("UN world series not complete")
    return by_year


def scaled(value: Decimal) -> float:
    return float(value.quantize(D("0.000001"), rounding=ROUND_HALF_UP))


def index(value: Decimal, baseline: Decimal) -> float:
    return scaled(D(100) * value / baseline)


def comparison(fao_rows: list[dict[str, str]], un_rows: list[dict[str, str]]) -> dict:
    fao = validate_fao(fao_rows)
    un = validate_un(un_rows)
    pop_base, births_base = un[BASE_YEAR]["population"], un[BASE_YEAR]["births"]
    food_base, per_capita_base = fao[BASE_YEAR]["661"], fao[BASE_YEAR]["664"]
    pop_series = []
    for year in UN_YEARS:
        u = un[year]
        days = 366 if calendar.isleap(year) else 365
        record_status = "historical_estimate" if year <= 2023 else "medium_projection"
        pop_series.append({
            "year": year,
            "status": record_status,
            "populationPersons": int(u["population"]),
            "birthsPersons": int(u["births"]),
            "deathsPersons": int(u["deaths"]),
            "naturalChangePersons": int(u["natural_change"]),
            "populationIndex2010": index(u["population"], pop_base),
            "annualBirthsIndex2010": index(u["births"], births_base),
            "daysInYear": days,
            "averageBirthsPerDay": scaled(u["births"] / days),
            "averageBirthsPerSecond": scaled(u["births"] / (days * 86400)),
        })
    chart = []
    for year in FOOD_YEARS:
        u = un[year]
        f = fao[year]
        total = f["661"]
        chart.append({
            "year": year,
            "populationPersons": int(u["population"]),
            "populationStatus": "historical_estimate" if year <= 2023 else "medium_projection",
            "populationIndex2010": index(u["population"], pop_base),
            "annualBirthsPersons": int(u["births"]),
            "annualBirthsIndex2010": index(u["births"], births_base),
            "foodEnergyMillionKcalSourceExact": format(total, "f"),
            "foodEnergyKcalSourceExact": format(total * D(1000000), ".0f"),
            "foodEnergyIndex2010": index(total, food_base),
            "foodPerCapitaKcalDay": scaled(f["664"]),
            "foodPerCapitaIndex2010": index(f["664"], per_capita_base),
            "foodSourceFlag": "E",
            "foodStatus": "FAO_estimate",
        })
    return {
        "schemaVersion": 1,
        "scope": "World aggregate only",
        "baselineYear": BASE_YEAR,
        "latestFoodDataYear": 2024,
        "populationHistoricalThrough": 2023,
        "populationProjectionFrom": 2024,
        "populationProjectionThrough": 2100,
        "sources": {
            "population": {
                "title": "United Nations World Population Prospects 2024, medium scenario",
                "publisher": "UN DESA Population Division",
                "sourceUrl": UN_URL,
                "indicatorNotesUrl": UN_NOTES_URL,
                "revisionNoteUrl": UN_UPDATE_URL,
                "summaryUrl": UN_SUMMARY,
                "sourceSHA256": UN_SHA,
                "license": "CC BY 3.0 IGO",
                "licenseUrl": "https://creativecommons.org/licenses/by/3.0/igo/",
                "retrievedUTC": "2026-12-30",
                "locationId": 900,
                "variantId": 2,
            },
            "food": {
                "title": "FAOSTAT Food Balances (2010-), 2026-12-21 edition",
                "publisher": "FAO",
                "sourceUrl": FAO_URL,
                "releaseUrl": FAO_RELEASE,
                "catalogUrl": "https://data.fao.org/catalog/iso/2f264bb6-1238-459a-bf8b-0e2d0a16804a",
                "sourceSHA256": FAO_SHA,
                "license": "CC BY 4.0 plus FAO statistical database terms",
                "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
                "termsUrl": FAO_TERMS,
                "retrievedUTC": "2026-12-30",
                "areaCode": 5000,
                "itemCode": 2901,
                "totalEnergyElementCode": 661,
                "perCapitaEnergyElementCode": 664,
                "flagMeaning": "E: estimated value",
            },
        },
        "method": {
            "comparison": "Each independent source series divided by its own 2010 value, multiplied by 100. No multiplication using WPP population.",
            "units": "Population in persons at 1 July; births/deaths are annual totals. FAO 661 total annual food supply energy in million kcal, 664 kcal/person/day. Index values unitless.",
            "foodDenominatorCaution": "FAO per-capita series uses its own population denominator, not this WPP population series. Food is energy available for human consumption, not consumption, individual access or nutritional adequacy.",
            "birthClockCaution": "Use current UTC year's WPP medium-projection annual births times elapsed fraction of the civil year. This is a modeled average, not live reported births; net population change is not births.",
            "noFoodProjection": "No red-line extrapolation beyond 2024. Future population projections do not imply food shortages.",
            "sourceRestrictions": "Use FAO data for statistical/research/evidence purposes with attribution, no promotion of commercial enterprise and no endorsement. Do not expose private external-flag denominator rows.",
        },
        "comparisonRows": chart,
        "populationRows": pop_series,
    }


def write_csv(path: Path, rows, fields):
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def main():
    base = Path(__file__).resolve().parent
    verify(base / "un-wpp-update-note.pdf", UN_UPDATE_SHA, 2_000_000)
    fao_rows = read_fao(base / "fao-fbs-source.zip")
    un_rows = read_un(base / "un-wpp-source.csv.gz", base / "un-indicator-notes.csv")
    data = comparison(fao_rows, un_rows)
    write_csv(base / "world-pop-food-comparison.csv", data["comparisonRows"], data["comparisonRows"][0].keys())
    write_csv(base / "world-population-births.csv", data["populationRows"], data["populationRows"][0].keys())
    (base / "world-pop-food.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Verified", len(data["comparisonRows"]), "overlap rows and", len(data["populationRows"]), "UN annual rows")
    print("2010", data["comparisonRows"][0])
    print("2024", data["comparisonRows"][-1])
    print("2026", next(row for row in data["populationRows"] if row["year"] == 2026))


if __name__ == "__main__":
    main()
