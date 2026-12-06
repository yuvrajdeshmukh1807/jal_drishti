# Data sources: what was checked, and what was found

Checked on 6 December 2026. Terms and availability change; re-check before relying on any of this.

## Summary

**No real training data was downloaded or used.** For each source below, either the reuse terms are not stated where the data is offered, or access needs registration, authorisation or a signed licence that only the project owner can accept. None of them could be cleared for use by reading public pages alone.

The models are therefore trained on **synthetic data, for software testing only**. See [MODEL_CARD.md](MODEL_CARD.md).

The largest gap is not on the list at all: **no public, verified dataset of individual borewell drilling outcomes (success, failure, depth, yield) was found.** Without local outcome records, a groundwater model can be built but cannot be checked against reality.

## How each source was checked

Each official page was opened and read. "Stated" below means the page says it. Where a page says nothing about licence or reuse, that is recorded as "not stated" rather than assumed to be open.

---

## 1. Central Ground Water Board (CGWB) and India-WRIS — groundwater levels

| | |
|---|---|
| Page read | https://cgwb.gov.in/node/1858 |
| Feeds | Groundwater level history |
| Coverage (stated) | About 25,000 monitoring stations. Levels measured four times a year (March–May, August, November, January). Compiled data since 1994. |
| Format (stated) | Compiled water-level data is published as PDF. Station data is shared through portals. |
| Access (stated) | Shared with the public through India-WRIS. A separate system, WIMS, is "for authorized users only". |
| Licence | **Not stated on the page.** It links a "Hydro-Meteorological Data Dissemination Policy", published as a scanned document that could not be read automatically. |

Portal addresses given on that CGWB page (not opened in this check): `indiawris.gov.in/wris/#/` and `gwdata.cgwb.gov.in/`.

**Before use:** read the dissemination policy and confirm reuse terms; obtain station-level data in a tabular format (the compiled PDFs are not suitable for training).

## 2. Geological Survey of India (GSI) — geology and rock type

| | |
|---|---|
| Document read | https://geodataindia.gov.in/assets/Document_Pdf/4.%20Data%20Dissemination%20policy%202019.pdf (GSI Data Sharing and Accessibility Policy, 2019) |
| Feeds | Geological formation, lithology |
| Coverage (stated) | Compiled geological maps of India at 1:50,000 scale with unified lithology and structure. |
| Format (stated) | Map services (WMS/WFS) and GIS downloads from the Bhukosh geoportal. |
| Access (stated) | Viewing is open. Downloading needs registration. The 1:50,000 compiled geology is free of charge to registered users. Restricted areas need further clearance. |
| Licence (stated, Annexure III) | A single-user, limited, non-exclusive, non-transferable licence for a named theme or project. Derived products are allowed with acknowledgement and a required notice. Copyright stays with GSI. Data may not be passed on. The user indemnifies GSI. |

The Bhukosh portal itself did not respond when checked, so the download process was not verified.

**Before use:** register, state the project, and accept the licence. The required notice and the no-transfer condition must be respected in the product.

## 3. India Meteorological Department (IMD) — rainfall

| | |
|---|---|
| Pages read | https://imdpune.gov.in/cmpg/Griddata/Rainfall_25_NetCDF.html and https://imdpune.gov.in/cmpg/Griddata/Rainfall_25_Bin.html |
| Feeds | Historical and seasonal rainfall |
| Coverage (stated) | All India, 0.25° grid, daily, 1901 to 2024. |
| Format (stated) | One NetCDF file per year, or binary GRD files with sample readers. |
| Access | No registration is mentioned on the pages. |
| Licence | **Not stated on the pages.** A citation is requested (Pai et al., 2014, MAUSAM 65(1)). IMD states it "cannot guarantee that the data are correct in all circumstances". |

This is the most technically ready source: the right variable, national coverage, a long record and an analysis-friendly format.

**Before use:** because no terms are stated, get written confirmation from IMD that use in a product is permitted.

## 4. NRSC Bhuvan (Bhujal) — groundwater prospects maps

| | |
|---|---|
| Pages read | https://bhuvan-app1.nrsc.gov.in/gwis/ and https://bhuvan-app1.nrsc.gov.in/gwis/docs/disclaimer.html |
| Feeds | Geology, geomorphology, aquifer indications |
| Coverage (stated) | Groundwater prospects mapped at 1:50,000 scale from satellite data. Stated accuracy "around 100 meters". |
| Access (stated) | Viewing through the portal. Depth and yield ranges are "For Authorized users only". Whether data can be downloaded is not stated. |
| Licence | **Not stated on the pages read.** |
| Stated limits | Maps are "generated with limited field checks"; pinpointing borewell points "may not be accurate"; a ground survey and geophysical survey are recommended. They are for narrowing down areas for follow-up surveys. |

**Before use:** authorisation is needed for the depth and yield information, which is the part of most value here. The stated 100 m accuracy is itself a reason not to present any model built on this as precise to a single field.

## 5. Verified local borewell records

Not found. No public source was identified that records, per borewell, where it was drilled, how deep, and whether it yielded.

**Before use:** these would need to be collected, for example through partnerships with state groundwater departments or drilling agencies, with consent and a clear data agreement.

---

## What to do next

1. Decide who will register with GSI and write to IMD and CGWB, since these are agreements made in the project's name.
2. Start with one district. A model needs dense local data far more than national coverage.
3. Prioritise outcome records (item 5). They are what makes validation possible.
4. When data arrives, record its source, licence, coverage and date in a provenance file. The training code refuses real data without one (see `load_real` in `jaldrishti_ml/data/datasets.py`).
