from django.urls import include, path

urlpatterns = [
    path("api/", include("logicorp.urls")),
]
