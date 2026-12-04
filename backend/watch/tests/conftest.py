"""Fixtures shared across test files. pytest loads this automatically for watch/tests."""

from watch.tests.test_digest import watcher  # noqa: F401  (a subscriber watching Bondi, with data)
