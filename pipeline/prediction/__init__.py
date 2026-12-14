"""Heat Shield India — Phase 5 Prediction & Heat Stress Package."""
from .heat_stress import (
    compute_noaa_heat_index_c,
    compute_stull_wet_bulb_c,
    compute_steadman_apparent_temp_c,
    compute_utci_if_valid,
    evaluate_heat_stress,
)
from .inference import load_trusted_model_bundle, predict_from_bundle, TRUSTED_ARTIFACTS

__all__ = [
    "compute_noaa_heat_index_c",
    "compute_stull_wet_bulb_c",
    "compute_steadman_apparent_temp_c",
    "compute_utci_if_valid",
    "evaluate_heat_stress",
    "load_trusted_model_bundle",
    "predict_from_bundle",
    "TRUSTED_ARTIFACTS",
]
