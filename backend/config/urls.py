from django.contrib import admin
from django.http import JsonResponse
from django.urls import path

from watch.api import api

admin.site.site_header = "Suburb Watch"
admin.site.site_title = "Suburb Watch admin"
admin.site.index_title = "Review and operations"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", api.urls),
    path("healthz", lambda r: JsonResponse({"ok": True})),
]
