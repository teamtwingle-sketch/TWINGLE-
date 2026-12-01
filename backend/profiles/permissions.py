from rest_framework import permissions
from .models import Profile


class IsProfileComplete(permissions.BasePermission):
    message = "Please complete your profile setup first to access this feature."
    code = "profile_incomplete"

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return False
        if user.is_staff or user.is_superuser:
            return True
        profile, _ = Profile.objects.get_or_create(user=user)
        return profile.is_complete
