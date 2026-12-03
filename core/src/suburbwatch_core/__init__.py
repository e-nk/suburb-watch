"""Suburb Watch core: the single source of truth for every number the app and notebook show.

Rule: nothing in this package imports Django. The notebook and the backend both call
these functions, so the analysis Luke reads is the analysis the app serves.
"""

__version__ = "0.1.0"
