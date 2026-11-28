from rest_framework import serializers
from .models import Report, Block

class ReportSerializer(serializers.ModelSerializer):
    reporter_email = serializers.ReadOnlyField(source='reporter.email')
    reported_user_email = serializers.ReadOnlyField(source='reported_user.email')
    reported_user_status = serializers.ReadOnlyField(source='reported_user.status')

    class Meta:
        model = Report
        fields = (
            'id', 'reporter', 'reporter_email', 'reported_user', 'reported_user_email',
            'reported_user_status', 'reason', 'explanation', 'resolved', 'action_taken', 'created_at'
        )
        read_only_fields = ('reporter', 'reporter_email', 'reported_user_email', 'reported_user_status', 'resolved', 'action_taken', 'created_at')

    def create(self, validated_data):
        validated_data['reporter'] = self.context['request'].user
        return super().create(validated_data)

class BlockSerializer(serializers.ModelSerializer):
    class Meta:
        model = Block
        fields = ('id', 'blocked_user', 'created_at')
        read_only_fields = ('blocker', 'created_at')

    def create(self, validated_data):
        blocker = self.context['request'].user
        blocked_user = validated_data['blocked_user']
        if blocker.id == blocked_user.id:
            raise serializers.ValidationError({"blocked_user": "You cannot block yourself."})
        block, _ = Block.objects.get_or_create(blocker=blocker, blocked_user=blocked_user)
        return block
