"""
Heat Shield India — Phase 5 Scientific Human Heat Stress Calculator (Python).

Implements established biometeorological formulas with strict validity domain checks:
  - NOAA / Rothfusz (1990) Heat Index (valid T >= 26.7 °C, RH >= 40%)
  - Stull (2011) Wet-Bulb Temperature (valid T in [-20, 50] °C, RH in [5, 99]%)
  - Australian Bureau of Meteorology Steadman Apparent Temperature
  - Authentic UTCI via `pythermalcomfort` ONLY when air temperature, relative humidity,
    10m wind speed, and genuine Mean Radiant Temperature (Tmrt) are ALL supplied and
    within documented validity bounds. NEVER substitutes LST for Tmrt.
"""
from __future__ import annotations

import math
from typing import Any


def compute_noaa_heat_index_c(temp_c: float | None, rh_pct: float | None) -> float | None:
    if temp_c is None or rh_pct is None:
        return None
    if not (math.isfinite(temp_c) and math.isfinite(rh_pct)):
        return None
    if temp_c < 26.7 or rh_pct < 40.0 or rh_pct > 100.0:
        return None

    t_f = temp_c * 9.0 / 5.0 + 32.0
    r = rh_pct
    hi_f = (
        -42.379
        + 2.04901523 * t_f
        + 10.14333127 * r
        - 0.22475541 * t_f * r
        - 0.00683783 * t_f * t_f
        - 0.05481717 * r * r
        + 0.00122874 * t_f * t_f * r
        + 0.00085282 * t_f * r * r
        - 0.00000199 * t_f * t_f * r * r
    )
    if r > 85.0 and 80.0 <= t_f <= 87.0:
        hi_f += ((r - 85.0) / 10.0) * ((87.0 - t_f) / 5.0)
    return round((hi_f - 32.0) * 5.0 / 9.0, 2)


def compute_stull_wet_bulb_c(temp_c: float | None, rh_pct: float | None) -> float | None:
    if temp_c is None or rh_pct is None:
        return None
    if not (math.isfinite(temp_c) and math.isfinite(rh_pct)):
        return None
    if temp_c < -20.0 or temp_c > 50.0 or rh_pct < 5.0 or rh_pct > 99.0:
        return None

    tw = (
        temp_c * math.atan(0.151977 * math.sqrt(rh_pct + 8.313659))
        + math.atan(temp_c + rh_pct)
        - math.atan(rh_pct - 1.676331)
        + 0.00391838 * (rh_pct ** 1.5) * math.atan(0.023101 * rh_pct)
        - 4.686035
    )
    return round(tw, 2)


def compute_steadman_apparent_temp_c(
    temp_c: float | None, rh_pct: float | None, wind_speed_10m_ms: float | None
) -> float | None:
    """Australian Bureau of Meteorology Steadman (1994) shade apparent temperature."""
    if temp_c is None or rh_pct is None or wind_speed_10m_ms is None:
        return None
    if not (math.isfinite(temp_c) and math.isfinite(rh_pct) and math.isfinite(wind_speed_10m_ms)):
        return None
    if rh_pct < 0.0 or rh_pct > 100.0 or wind_speed_10m_ms < 0.0:
        return None
    vapor_pressure_hpa = (rh_pct / 100.0) * 6.105 * math.exp((17.27 * temp_c) / (237.7 + temp_c))
    at_c = temp_c + 0.33 * vapor_pressure_hpa - 0.70 * wind_speed_10m_ms - 4.00
    return round(at_c, 2)


def _classify_utci(utci_c: float) -> str:
    if utci_c > 46.0:
        return "Extreme heat stress"
    if utci_c > 38.0:
        return "Very strong heat stress"
    if utci_c > 32.0:
        return "Strong heat stress"
    if utci_c > 26.0:
        return "Moderate heat stress"
    if utci_c >= 9.0:
        return "No thermal stress"
    return "Cold stress"


def compute_utci_if_valid(
    air_temp_c: float | None,
    rh_pct: float | None,
    wind_speed_10m_ms: float | None,
    mean_radiant_temp_c: float | None,
) -> dict[str, Any]:
    """
    Compute UTCI using `pythermalcomfort.models.utci` ONLY when all 4 physical inputs
    (including genuine Mean Radiant Temperature Tmrt) are supplied within valid bounds.
    """
    missing = []
    if air_temp_c is None:
        missing.append("air_temp_c")
    if rh_pct is None:
        missing.append("rh_pct")
    if wind_speed_10m_ms is None:
        missing.append("wind_speed_10m_ms")
    if mean_radiant_temp_c is None:
        missing.append("mean_radiant_temp_c (Tmrt)")

    if missing:
        return {
            "status": "UNAVAILABLE",
            "value_c": None,
            "category": "Unavailable",
            "reason": f"Missing required physical UTCI input(s): {', '.join(missing)}. LST is NOT substituted for Tmrt.",
        }

    # Documented UTCI operational validity domain (Bröde et al., 2012)
    tmrt_diff = mean_radiant_temp_c - air_temp_c
    if not (-50.0 <= air_temp_c <= 50.0):
        return {
            "status": "UNAVAILABLE",
            "value_c": None,
            "category": "Unavailable",
            "reason": "Air temperature outside UTCI operational validity range [-50, 50] °C.",
        }
    if not (-30.0 <= tmrt_diff <= 70.0):
        return {
            "status": "UNAVAILABLE",
            "value_c": None,
            "category": "Unavailable",
            "reason": "Tmrt - Ta outside UTCI operational validity range [-30, 70] °C.",
        }
    if not (0.5 <= wind_speed_10m_ms <= 17.0):
        return {
            "status": "UNAVAILABLE",
            "value_c": None,
            "category": "Unavailable",
            "reason": "10m wind speed outside UTCI operational validity range [0.5, 17.0] m/s.",
        }
    if not (5.0 <= rh_pct <= 100.0):
        return {
            "status": "UNAVAILABLE",
            "value_c": None,
            "category": "Unavailable",
            "reason": "Relative humidity outside UTCI operational validity range [5, 100] %.",
        }

    try:
        from pythermalcomfort.models import utci as ptc_utci

        res = ptc_utci(
            tdb=air_temp_c,
            tr=mean_radiant_temp_c,
            v=wind_speed_10m_ms,
            rh=rh_pct,
            limit_inputs=True,
        )
        # pythermalcomfort >= 2.10 returns dataclass/namedtuple with .utci
        val = float(res.utci) if hasattr(res, "utci") else float(res)
        if not math.isfinite(val):
            return {
                "status": "UNAVAILABLE",
                "value_c": None,
                "category": "Unavailable",
                "reason": "Inputs outside pythermalcomfort UTCI validity bounds.",
            }
        val = round(val, 2)
        return {
            "status": "COMPUTED",
            "value_c": val,
            "category": _classify_utci(val),
            "formula": "UTCI (Bröde et al. 2012) via pythermalcomfort",
        }
    except Exception as exc:
        return {
            "status": "UNAVAILABLE",
            "value_c": None,
            "category": "Unavailable",
            "reason": f"UTCI computation error: {exc}",
        }


def evaluate_heat_stress(
    air_temp_c: float | None,
    rh_pct: float | None,
    wind_speed_10m_ms: float | None = None,
    mean_radiant_temp_c: float | None = None,
) -> dict[str, Any]:
    """Full scientific heat stress bundle with explicit provenance and limitations."""
    hi = compute_noaa_heat_index_c(air_temp_c, rh_pct)
    tw = compute_stull_wet_bulb_c(air_temp_c, rh_pct)
    at = compute_steadman_apparent_temp_c(air_temp_c, rh_pct, wind_speed_10m_ms)
    utci_res = compute_utci_if_valid(air_temp_c, rh_pct, wind_speed_10m_ms, mean_radiant_temp_c)

    return {
        "apparent_temperature_c": {
            "value": at,
            "status": "COMPUTED" if at is not None else "UNAVAILABLE",
            "formula": "Steadman (1994) Australian BoM shade apparent temperature",
        },
        "heat_index_c": {
            "value": hi,
            "status": "COMPUTED" if hi is not None else "UNAVAILABLE",
            "formula": "NOAA Rothfusz (1990) Heat Index regression",
        },
        "wet_bulb_temperature_c": {
            "value": tw,
            "status": "COMPUTED" if tw is not None else "UNAVAILABLE",
            "formula": "Stull (2011) empirical wet-bulb formula (standard sea-level pressure)",
        },
        "utci_c": utci_res,
        "limitations": [
            "Deterministic biometeorological equations; NOT a replacement for official IMD heatwave warnings.",
            "UTCI is strictly UNAVAILABLE unless genuine Mean Radiant Temperature (Tmrt) is supplied.",
            "Land Surface Temperature (LST) is never substituted for Mean Radiant Temperature (Tmrt).",
        ],
    }
