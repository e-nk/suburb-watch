from django.conf import settings
from django.db import models


class Suburb(models.Model):
    name = models.CharField(max_length=120, unique=True, help_text="Exact official SAL name")
    state_abbr = models.CharField(max_length=3)
    postcode = models.CharField(max_length=4, blank=True)
    lat = models.FloatField(null=True, blank=True)
    lng = models.FloatField(null=True, blank=True)
    population = models.PositiveIntegerField(null=True, blank=True)
    dwellings = models.PositiveIntegerField(null=True, blank=True)
    sample_gnaf_id = models.CharField(max_length=32, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name}, {self.state_abbr}"


class PipelineRun(models.Model):
    class Status(models.TextChoices):
        RUNNING = "running"
        SUCCEEDED = "succeeded"
        PARTIAL = "partial"
        FAILED = "failed"

    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=Status, default=Status.RUNNING)
    total_cost_cents = models.DecimalField(max_digits=10, decimal_places=4, default=0)
    call_count = models.PositiveIntegerField(default=0)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self) -> str:
        return f"Run {self.pk} ({self.status})"


class ApiCall(models.Model):
    run = models.ForeignKey(PipelineRun, on_delete=models.CASCADE, related_name="calls")
    path = models.CharField(max_length=300)
    status = models.PositiveSmallIntegerField()
    cost_cents = models.DecimalField(max_digits=8, decimal_places=4, default=0)
    elapsed_ms = models.PositiveIntegerField(default=0)


class Snapshot(models.Model):
    suburb = models.ForeignKey(Suburb, on_delete=models.CASCADE, related_name="snapshots")
    run = models.ForeignKey(PipelineRun, on_delete=models.SET_NULL, null=True, blank=True)
    week = models.DateField(help_text="Monday of the snapshot week")

    house_growth_low = models.FloatField(null=True, blank=True)
    house_growth_mid = models.FloatField(null=True, blank=True)
    house_growth_high = models.FloatField(null=True, blank=True)
    unit_growth_low = models.FloatField(null=True, blank=True)
    unit_growth_mid = models.FloatField(null=True, blank=True)
    unit_growth_high = models.FloatField(null=True, blank=True)

    median_price_house = models.FloatField(null=True, blank=True)
    cash_rate_pct = models.FloatField(null=True, blank=True)
    household_income_weekly = models.FloatField(null=True, blank=True)
    affordability_ratio = models.FloatField(null=True, blank=True)
    required_income_annual = models.FloatField(null=True, blank=True)

    errors = models.JSONField(default=dict, blank=True)
    raw = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-week"]
        constraints = [
            models.UniqueConstraint(fields=["suburb", "week"], name="one_snapshot_per_week")
        ]

    def __str__(self) -> str:
        return f"{self.suburb.name} @ {self.week}"


class Commentary(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft (awaiting review)"
        APPROVED = "approved"
        REJECTED = "rejected"
        FAILED_CHECK = "failed_check", "Failed fact-check"

    snapshot = models.OneToOneField(Snapshot, on_delete=models.CASCADE, related_name="commentary")
    headline = models.CharField(max_length=200)
    body = models.TextField()
    model = models.CharField(max_length=60)
    status = models.CharField(max_length=14, choices=Status, default=Status.DRAFT)
    factcheck = models.JSONField(default=dict)
    facts = models.JSONField(default=dict, help_text="The only numbers the model was given")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "commentary"

    def __str__(self) -> str:
        return self.headline


class Subscriber(models.Model):
    email = models.EmailField(unique=True)
    suburbs = models.ManyToManyField(Suburb, related_name="subscribers", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    klaviyo_synced_at = models.DateTimeField(null=True, blank=True)

    def __str__(self) -> str:
        return self.email


class SuburbSeries(models.Model):
    """Raw history payload for one suburb and metric, stored as returned.

    We keep the API's own shape and re-run the strict parsers on read, so there is one
    parsing path for everything (core.series), not a second one hidden in the database.
    """

    class Metric(models.TextChoices):
        PRICE = "price", "Median sale price"
        RENT = "rent", "Median weekly rent"

    suburb = models.ForeignKey(Suburb, on_delete=models.CASCADE, related_name="series")
    metric = models.CharField(max_length=8, choices=Metric)
    data = models.JSONField()
    last_date = models.DateField(null=True, blank=True)
    run = models.ForeignKey(PipelineRun, on_delete=models.SET_NULL, null=True, blank=True)
    fetched_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["suburb", "metric"], name="one_series_per_metric")
        ]
        verbose_name_plural = "suburb series"

    def __str__(self) -> str:
        return f"{self.suburb.name} {self.metric} to {self.last_date}"


class EconomicSeries(models.Model):
    """National series shared by every suburb: RBA cash rate decisions and quarterly CPI."""

    class Key(models.TextChoices):
        CASH_RATE = "cash_rate", "RBA cash rate decisions"
        CPI = "cpi", "CPI, all groups, quarterly"

    key = models.CharField(max_length=12, choices=Key, unique=True)
    data = models.JSONField()
    last_date = models.DateField(null=True, blank=True)
    fetched_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "economic series"

    def __str__(self) -> str:
        return f"{self.key} to {self.last_date}"
