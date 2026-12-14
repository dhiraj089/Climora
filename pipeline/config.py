"""
HeatShield pipeline configuration.

Central place for city bounds, date windows, grid resolution and coefficients so
every stage (data pull -> LST retrieval -> ML -> optimization) stays consistent
with the web dashboard in lib/.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CityConfig:
    name: str
    # bounding box: (min_lon, min_lat, max_lon, max_lat)
    bbox: tuple[float, float, float, float]
    # pre-monsoon hot-season window used for the composite (peak UHI in India)
    start_date: str = "2024-03-15"
    end_date: str = "2024-05-31"
    # grid resolution in metres per cell (~1 km keeps parity with the dashboard)
    cell_size_m: int = 1000
    max_cloud_pct: int = 15


# Pilot city. Add more entries to scale to other Indian cities (Feature: scalable).
CITIES: dict[str, CityConfig] = {
    "mumbai": CityConfig(
        name="Mumbai",
        bbox=(72.77, 18.89, 72.98, 19.28),
    ),
    "delhi": CityConfig(
        name="Delhi",
        bbox=(76.84, 28.40, 77.35, 28.88),
    ),
    "ahmedabad": CityConfig(
        name="Ahmedabad",
        bbox=(72.48, 22.95, 72.70, 23.13),
    ),
}

# UTCI thermal-stress thresholds (Brode et al. 2012) - MUST match lib/synthetic-data.ts
UTCI_HIGH = 38.0
UTCI_MEDIUM = 32.0

# Feature list fed to the ML models (order matters for SHAP + PINN)
FEATURES: list[str] = [
    "ndvi", "ndbi", "albedo", "building_density", "air_temp", "humidity",
]

OUTPUT_DIR = "output"
