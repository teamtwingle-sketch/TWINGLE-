from rest_framework import generics, permissions
from rest_framework.exceptions import ValidationError
from .models import Report, Block
from .serializers import ReportSerializer, BlockSerializer
from profiles.permissions import IsProfileComplete

class ReportCreateView(generics.CreateAPIView):
    queryset = Report.objects.all()
    serializer_class = ReportSerializer
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def perform_create(self, serializer):
        reported_user = serializer.validated_data['reported_user']
        if reported_user.id == self.request.user.id:
            raise ValidationError({"error": "You cannot report yourself."})

        report = serializer.save(reporter=self.request.user)

        # Count distinct reporters so one user cannot spam auto-bans
        distinct_reporters = Report.objects.filter(reported_user=reported_user).values('reporter').distinct().count()

        if distinct_reporters >= 3 and reported_user.status == 'active':
            reported_user.status = 'under_review'
            reported_user.save()

        if distinct_reporters >= 10 and not reported_user.is_superuser:
            reported_user.status = 'temp_banned'
            reported_user.save()
            Report.objects.filter(reported_user=reported_user).update(action_taken="Auto-temp-banned (10+ reporters)")

class BlockCreateView(generics.CreateAPIView):
    queryset = Block.objects.all()
    serializer_class = BlockSerializer
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)
