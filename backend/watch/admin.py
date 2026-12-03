from django.contrib import admin, messages
from django.utils import timezone

from .models import ApiCall, Commentary, PipelineRun, Snapshot, Subscriber, Suburb


@admin.register(Suburb)
class SuburbAdmin(admin.ModelAdmin):
    list_display = ("name", "state_abbr", "postcode", "population", "dwellings")
    list_filter = ("state_abbr",)
    search_fields = ("name", "postcode")


class ApiCallInline(admin.TabularInline):
    model = ApiCall
    extra = 0
    can_delete = False
    readonly_fields = ("path", "status", "cost_cents", "elapsed_ms")


@admin.register(PipelineRun)
class PipelineRunAdmin(admin.ModelAdmin):
    list_display = ("id", "started_at", "status", "call_count", "total_cost_cents")
    list_filter = ("status",)
    readonly_fields = [f.name for f in PipelineRun._meta.fields]
    inlines = [ApiCallInline]


@admin.register(Snapshot)
class SnapshotAdmin(admin.ModelAdmin):
    list_display = (
        "suburb",
        "week",
        "house_growth_low",
        "house_growth_mid",
        "house_growth_high",
        "median_price_house",
        "affordability_ratio",
    )
    list_filter = ("week", "suburb__state_abbr")
    readonly_fields = [f.name for f in Snapshot._meta.fields]


@admin.register(Commentary)
class CommentaryAdmin(admin.ModelAdmin):
    """Human-in-the-loop: nothing the model writes reaches a subscriber until approved."""

    list_display = ("headline", "suburb", "week", "status", "model", "check_passed")
    list_filter = ("status", "model")
    readonly_fields = ("snapshot", "model", "facts", "factcheck", "reviewed_by", "reviewed_at")
    actions = ["approve", "reject"]

    @admin.display(description="Suburb")
    def suburb(self, obj):
        return obj.snapshot.suburb.name

    @admin.display(description="Week")
    def week(self, obj):
        return obj.snapshot.week

    @admin.display(boolean=True, description="Fact-check")
    def check_passed(self, obj):
        return bool(obj.factcheck.get("passed"))

    @admin.action(description="Approve selected (fact-check must pass)")
    def approve(self, request, queryset):
        ok = queryset.filter(factcheck__passed=True).exclude(status=Commentary.Status.APPROVED)
        blocked = queryset.exclude(factcheck__passed=True).count()
        n = ok.update(
            status=Commentary.Status.APPROVED, reviewed_by=request.user, reviewed_at=timezone.now()
        )
        self.message_user(request, f"Approved {n}.")
        if blocked:
            self.message_user(
                request, f"{blocked} blocked: failed fact-check. Edit or reject.", messages.WARNING
            )

    @admin.action(description="Reject selected")
    def reject(self, request, queryset):
        n = queryset.update(
            status=Commentary.Status.REJECTED, reviewed_by=request.user, reviewed_at=timezone.now()
        )
        self.message_user(request, f"Rejected {n}.")


@admin.register(Subscriber)
class SubscriberAdmin(admin.ModelAdmin):
    list_display = ("email", "created_at", "klaviyo_synced_at")
    filter_horizontal = ("suburbs",)
    search_fields = ("email",)
