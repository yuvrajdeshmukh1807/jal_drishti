# Example calls to the prediction API. Start the server first:
#   .\.venv\Scripts\python.exe -m uvicorn jaldrishti_ml.api.main:app --port 8000
#
# Every value below is invented for demonstration.

$base = "http://127.0.0.1:8000"

$site = @{
  latitude = 19.8421; longitude = 75.8893
  elevation_m = 505; slope_percent = 2.1; drainage_density_km_per_km2 = 2.0; distance_to_stream_km = 0.8
  soil_type = "black_cotton"; geological_formation = "deccan_trap"; lithology = "weathered_basalt"
  annual_rainfall_mm = 760; monsoon_rainfall_mm = 630; rainfall_variability_cv = 0.25
  aquifer_type = "unconfined"; aquifer_thickness_m = 28; weathered_zone_thickness_m = 16
  pre_monsoon_depth_m = 11.5; post_monsoon_depth_m = 6.0; water_level_trend_m_per_year = 0.2
  observations_as_of = "2026-11-20"
  nearby_borewell_count = 8; nearby_success_rate = 0.75; nearby_median_depth_m = 62
}

$borewell = $site.Clone()
$borewell.water_level_trend_m_per_year = 1.4
$borewell.pre_monsoon_depth_m = 24
$borewell.post_monsoon_depth_m = 17
$borewell.borewell = @{ borewell_depth_m = 58; borewell_age_years = 14; pump_hours_per_day = 9; recent_yield_change_percent = -35 }

function Invoke-Api($path, $body) {
  Invoke-RestMethod -Method Post -Uri "$base$path" -ContentType "application/json" -Body ($body | ConvertTo-Json -Depth 5)
}

function Show-Result($title, $result) {
  "`n=== $title ==="
  "status      : $($result.status)"
  "label       : $($result.label)"
  "summary     : $($result.summary)"
  if ($result.prediction) { "prediction  : $($result.prediction | ConvertTo-Json -Compress -Depth 4)" }
  if ($result.confidence) { "confidence  : level=$($result.confidence.level) $($result.confidence.explanation)" }
  foreach ($factor in $result.contributing_factors) { "factor      : $($factor.explanation)" }
  foreach ($reason in $result.reasons) { "reason      : $reason" }
  foreach ($help in $result.what_would_help) { "would help  : $help" }
  "model       : $($result.model.name) $($result.model.version) (validated: $($result.model.validated))"
  "freshness   : training data as of $($result.data_freshness.training_data_as_of); readings as of $($result.data_freshness.observations_as_of)"
  "inputs given: $(($result.data_sources.inputs | Where-Object provided | ForEach-Object label) -join ', ')"
  foreach ($limit in $result.limitations) { "limitation  : $limit" }
}

Show-Result "Groundwater potential" (Invoke-Api "/api/predict/groundwater" $site)
Show-Result "Depth" (Invoke-Api "/api/predict/depth" $site)
Show-Result "Borewell failure risk" (Invoke-Api "/api/predict/failure-risk" $borewell)
Show-Result "Coordinates only (declined)" (Invoke-Api "/api/predict/groundwater" @{ latitude = 19.8421; longitude = 75.8893 })
$elsewhere = $site.Clone(); $elsewhere.latitude = 18.5204; $elsewhere.longitude = 73.8567
Show-Result "Outside the trained area (declined)" (Invoke-Api "/api/predict/depth" $elsewhere)

$status = Invoke-RestMethod "$base/api/model/status"
"`n=== Model status ==="
"ready: $($status.ready) | demonstration_only: $($status.demonstration_only)"
foreach ($name in "potential", "depth", "failure_risk") {
  $model = $status.models.$name
  "$name : version $($model.version) | validated $($model.validated) | trained on $($model.training_data.kind) data ($($model.training_data.rows) rows)"
}
"data sources: " + (($status.data_sources | ForEach-Object { "$($_.id)=$($_.status)" }) -join ", ")
