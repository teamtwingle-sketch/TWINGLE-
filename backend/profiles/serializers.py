
from rest_framework import serializers
from .models import Profile, Interest, UserPhoto

class InterestSerializer(serializers.ModelSerializer):
    class Meta:
        model = Interest
        fields = '__all__'

class UserPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPhoto
        fields = ('id', 'image', 'is_primary', 'is_approved')
        read_only_fields = ('is_approved',)

class ProfileSerializer(serializers.ModelSerializer):
    interests = InterestSerializer(many=True, read_only=True)
    interest_ids = serializers.ListField(
        child=serializers.IntegerField(), write_only=True, required=False
    )
    user_id = serializers.IntegerField(source='user.id', read_only=True)
    user_email = serializers.EmailField(source='user.email', read_only=True)
    photos = serializers.SerializerMethodField()
    is_premium = serializers.BooleanField(source='user.has_active_premium', read_only=True)
    premium_expiry = serializers.DateTimeField(source='user.premium_expiry', read_only=True)
    is_staff = serializers.BooleanField(source='user.is_staff', read_only=True)
    swipes_today = serializers.IntegerField(source='user.effective_swipes_today', read_only=True)
    daily_swipe_limit = serializers.IntegerField(source='user.effective_daily_swipe_limit', read_only=True)
    swipe_limit_reached = serializers.BooleanField(source='user.is_swipe_limit_reached', read_only=True)
    explore_swipes_today = serializers.IntegerField(source='user.effective_explore_swipes_today', read_only=True)
    explore_daily_swipe_limit = serializers.IntegerField(source='user.effective_explore_daily_swipe_limit', read_only=True)
    explore_swipe_limit_reached = serializers.BooleanField(source='user.is_explore_swipe_limit_reached', read_only=True)
    is_profile_complete = serializers.SerializerMethodField()
    missing_profile_fields = serializers.SerializerMethodField()

    def get_is_profile_complete(self, obj):
        if obj.user.is_staff or obj.user.is_superuser:
            return True
        return obj.is_complete

    def get_missing_profile_fields(self, obj):
        if obj.user.is_staff or obj.user.is_superuser:
            return []
        return obj.missing_required_fields

    def get_photos(self, obj):
        qs = obj.user.photos.order_by('-is_primary', 'id')
        return UserPhotoSerializer(qs, many=True).data

    def validate_dob(self, value):
        from datetime import date
        if value is None:
            return value
        today = date.today()
        # Calculate age
        age = today.year - value.year - ((today.month, today.day) < (value.month, value.day))
        if age < 18:
            raise serializers.ValidationError("You must be at least 18 years old.")
        return value

    def validate_height_cm(self, value):
        if value is not None and (value < 100 or value > 250):
            raise serializers.ValidationError("Height must be between 100 and 250 cm.")
        return value

    def validate_first_name(self, value):
        return (value or '').strip()

    class Meta:
        model = Profile
        fields = (
            'id', 'user_id', 'user_email', 'first_name', 'dob', 'age', 'gender', 'interested_in',
            'district', 'height_cm', 'relationship_intents', 'bio', 'instagram_handle',
            'interests', 'interest_ids', 'photos', 'is_premium', 'premium_expiry', 'is_staff',
            'swipes_today', 'daily_swipe_limit', 'swipe_limit_reached',
            'explore_swipes_today', 'explore_daily_swipe_limit', 'explore_swipe_limit_reached',
            'is_profile_complete', 'missing_profile_fields',
            'is_verified', 'verification_status', 'verification_image'
        )
        read_only_fields = ('age',)

    def create(self, validated_data):
        interest_ids = validated_data.pop('interest_ids', [])
        profile = Profile.objects.create(**validated_data)
        if interest_ids:
            profile.interests.set(interest_ids)
        return profile

    def update(self, instance, validated_data):
        interest_ids = validated_data.pop('interest_ids', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if interest_ids is not None:
            instance.interests.set(interest_ids)
        return instance

class _PublicProfileFieldsMixin(serializers.Serializer):
    user_id = serializers.IntegerField(source='user.id', read_only=True)
    photos = serializers.SerializerMethodField()
    is_matched = serializers.SerializerMethodField()
    has_liked = serializers.SerializerMethodField()
    they_liked_me = serializers.SerializerMethodField()

    def get_photos(self, obj):
        qs = obj.user.photos.order_by('-is_primary', 'id')
        return UserPhotoSerializer(qs, many=True).data

    def get_is_matched(self, obj):
        request = self.context.get('request')
        if not request:
            return False
        from matches.models import Match
        return Match.objects.filter(users=request.user).filter(users=obj.user).exists()

    def get_has_liked(self, obj):
        request = self.context.get('request')
        if not request:
            return False
        from matches.models import Swipe
        return Swipe.objects.filter(swiper=request.user, target=obj.user, action='like').exists()

    def get_they_liked_me(self, obj):
        request = self.context.get('request')
        if not request:
            return False
        from matches.models import Swipe
        return Swipe.objects.filter(swiper=obj.user, target=request.user, action='like').exists()


class PublicProfileSerializer(_PublicProfileFieldsMixin, serializers.ModelSerializer):
    interests = InterestSerializer(many=True, read_only=True)

    class Meta:
        model = Profile
        fields = (
            'id', 'user_id', 'first_name', 'age', 'gender', 'interested_in',
            'district', 'height_cm', 'relationship_intents', 'bio', 'instagram_handle',
            'interests', 'photos', 'is_verified', 'is_matched', 'has_liked', 'they_liked_me',
        )


class BasicProfileSerializer(_PublicProfileFieldsMixin, serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = (
            'id', 'user_id', 'first_name', 'age', 'gender', 'district',
            'bio', 'instagram_handle', 'photos', 'is_verified',
            'is_matched', 'has_liked', 'they_liked_me',
        )
