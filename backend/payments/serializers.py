
from rest_framework import serializers
from .models import PaymentRequest, SubscriptionPlan

class SubscriptionPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = '__all__'

class PaymentRequestSerializer(serializers.ModelSerializer):
    plan_name = serializers.ReadOnlyField(source='plan.name')
    user_email = serializers.ReadOnlyField(source='user.email')

    class Meta:
        model = PaymentRequest
        fields = ('id', 'user', 'user_email', 'plan', 'plan_name', 'screenshot', 'transaction_id', 'status', 'created_at')
        read_only_fields = ('user', 'user_email', 'plan_name', 'status', 'created_at')
