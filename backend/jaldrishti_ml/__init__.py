"""JalDrishti groundwater prediction engine.

Three separate models, because these are three different questions:

* potential     - how likely is a site to hold useful groundwater? (High / Moderate / Low)
* depth         - how deep is the water-bearing zone likely to be? (metres, with a range)
* failure risk  - how likely is an existing borewell to fail? (Low / Moderate / High)

The engine refuses to answer when the evidence is too thin, and it labels
every output produced from synthetic training data as DEMONSTRATION ONLY.
"""

__version__ = "0.1.0"
