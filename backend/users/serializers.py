
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import User

class MyTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        if self.user.status in ('perm_banned', 'temp_banned'):
            raise serializers.ValidationError({'detail': 'Your account has been suspended.'})
        from profiles.models import Profile
        profile, _ = Profile.objects.get_or_create(user=self.user)
        data['user_id'] = self.user.id
        data['is_staff'] = self.user.is_staff
        data['is_superuser'] = self.user.is_superuser
        data['is_profile_complete'] = (
            True if (self.user.is_staff or self.user.is_superuser) else profile.is_complete
        )
        return data

class UserSerializer(serializers.ModelSerializer):
    is_premium = serializers.BooleanField(source='has_active_premium', read_only=True)
    swipes_today = serializers.IntegerField(source='effective_swipes_today', read_only=True)
    daily_swipe_limit = serializers.IntegerField(source='effective_daily_swipe_limit', read_only=True)
    swipe_limit_reached = serializers.BooleanField(source='is_swipe_limit_reached', read_only=True)
    explore_swipes_today = serializers.IntegerField(source='effective_explore_swipes_today', read_only=True)
    explore_daily_swipe_limit = serializers.IntegerField(source='effective_explore_daily_swipe_limit', read_only=True)
    explore_swipe_limit_reached = serializers.BooleanField(source='is_explore_swipe_limit_reached', read_only=True)
    is_profile_complete = serializers.SerializerMethodField()

    def get_is_profile_complete(self, obj):
        if obj.is_staff or obj.is_superuser:
            return True
        from profiles.models import Profile
        profile, _ = Profile.objects.get_or_create(user=obj)
        return profile.is_complete

    class Meta:
        model = User
        fields = (
            'id', 'email', 'status', 'tier', 'is_premium', 'is_staff', 'is_superuser', 'premium_expiry',
            'swipes_today', 'daily_swipe_limit', 'swipe_limit_reached',
            'explore_swipes_today', 'explore_daily_swipe_limit', 'explore_swipe_limit_reached',
            'is_profile_complete',
        )
        read_only_fields = (
            'id', 'status', 'tier', 'is_premium', 'is_staff', 'is_superuser', 'premium_expiry',
            'swipes_today', 'daily_swipe_limit', 'swipe_limit_reached',
            'explore_swipes_today', 'explore_daily_swipe_limit', 'explore_swipe_limit_reached',
            'is_profile_complete',
        )

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ('email', 'password')

    def create(self, validated_data):
        user = User.objects.create_user(
            email=validated_data['email'],
            password=validated_data['password']
        )
        return user

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import Notification
        model = Notification
        fields = ('id', 'title', 'body', 'type', 'is_read', 'created_at', 'related_id')
        read_only_fields = ('id', 'title', 'body', 'type', 'created_at', 'related_id')
