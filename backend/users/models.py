
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models

class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('The Email field must be set')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(email, password, **extra_fields)

class User(AbstractUser):
    username = None
    email = models.EmailField('email address', unique=True)
    
    # Status
    STATUS_CHOICES = (
        ('active', 'Active'),
        ('under_review', 'Under Review'),
        ('temp_banned', 'Temporarily Banned'),
        ('perm_banned', 'Permanently Banned'),
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    
    # Premium features
    TIER_CHOICES = (
        ('normal', 'Normal'),
        ('gold', 'Gold'),
        ('platinum', 'Platinum'),
    )
    tier = models.CharField(max_length=10, choices=TIER_CHOICES, default='normal')
    
    is_premium = models.BooleanField(default=False)
    premium_expiry = models.DateTimeField(null=True, blank=True)
    
    # Daily Swipe Limits
    swipes_today = models.IntegerField(default=0)
    daily_swipe_limit = models.IntegerField(default=6) # 6 (Normal), 60 (Gold), 1000000 (Platinum)
    last_swipe_date = models.DateField(auto_now_add=True)

    # Explore Daily Swipe Limits
    explore_swipes_today = models.IntegerField(default=0)
    explore_daily_swipe_limit = models.IntegerField(default=17) # 17 (Normal), 60 (Gold), 1000000 (Platinum)
    last_explore_swipe_date = models.DateField(auto_now_add=True)
    
    # Back Swipe Limits
    back_swipes_today = models.IntegerField(default=0)
    daily_back_swipe_limit = models.IntegerField(default=6) # 6 (Normal), 60 (Gold), 1000000 (Platinum)
    last_back_swipe_date = models.DateField(auto_now_add=True)

    last_activity = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = []

    objects = UserManager()

    def __str__(self):
        return self.email

    @property
    def effective_daily_swipe_limit(self):
        if self.has_active_premium:
            if (self.tier or '').lower() == 'platinum' or (self.daily_swipe_limit or 0) >= 100000:
                return 1000000
            return max(self.daily_swipe_limit or 60, 60)
        return 6

    @property
    def effective_swipes_today(self):
        from django.utils import timezone
        if self.last_swipe_date and self.last_swipe_date < timezone.localdate():
            return 0
        return self.swipes_today

    @property
    def is_swipe_limit_reached(self):
        if self.has_active_premium:
            if (self.tier or '').lower() == 'platinum' or (self.daily_swipe_limit or 0) >= 100000:
                return False
            return self.effective_swipes_today >= self.effective_daily_swipe_limit
        return self.effective_swipes_today >= 6

    @property
    def effective_explore_daily_swipe_limit(self):
        if self.has_active_premium:
            if (self.tier or '').lower() == 'platinum' or (self.daily_swipe_limit or 0) >= 100000:
                return 1000000
            return max(self.explore_daily_swipe_limit or 60, self.daily_swipe_limit or 60, 60)
        return 17

    @property
    def effective_explore_swipes_today(self):
        from django.utils import timezone
        if self.last_explore_swipe_date and self.last_explore_swipe_date < timezone.localdate():
            return 0
        return self.explore_swipes_today

    @property
    def is_explore_swipe_limit_reached(self):
        if self.has_active_premium:
            if (self.tier or '').lower() == 'platinum' or (self.daily_swipe_limit or 0) >= 100000:
                return False
            return self.effective_explore_swipes_today >= self.effective_explore_daily_swipe_limit
        return self.effective_explore_swipes_today >= 17

    @property
    def display_name(self):
        """Return profile first_name if set, falling back to user first_name or 'User'."""
        try:
            if self.profile.first_name:
                return self.profile.first_name
        except Exception:
            pass
        return self.first_name or "User"

    @property
    def has_active_premium(self):
        """Return True if premium is active and not past premium_expiry, downgrading expired users."""
        from datetime import date, datetime, time
        from django.utils import timezone

        active_flag = self.is_premium or (bool(self.tier) and self.tier.lower() in ('gold', 'platinum'))
        if not active_flag:
            return False

        if not self.premium_expiry:
            return True

        expiry = self.premium_expiry
        if isinstance(expiry, date) and not isinstance(expiry, datetime):
            expiry = datetime.combine(expiry, time.max)
        if timezone.is_naive(expiry):
            expiry = timezone.make_aware(expiry, timezone.get_current_timezone())

        if expiry < timezone.now():
            self.is_premium = False
            self.tier = 'normal'
            self.daily_swipe_limit = 6
            self.daily_back_swipe_limit = 6
            self.explore_daily_swipe_limit = 17
            self.save(update_fields=[
                'is_premium',
                'tier',
                'daily_swipe_limit',
                'daily_back_swipe_limit',
                'explore_daily_swipe_limit',
            ])
            return False

        return True

    def activate_subscription(self, days, plan_name=''):
        """Activate or extend a Gold/Platinum subscription consistently."""
        from datetime import date, datetime, time, timedelta
        from django.utils import timezone

        now = timezone.now()
        name_lower = (plan_name or '').lower()
        if 'platinum' in name_lower or days >= 90:
            self.tier = 'platinum'
            self.daily_swipe_limit = 1000000
            self.daily_back_swipe_limit = 1000000
            self.explore_daily_swipe_limit = 1000000
        else:
            self.tier = 'gold'
            self.daily_swipe_limit = 60
            self.daily_back_swipe_limit = 60
            self.explore_daily_swipe_limit = 60

        self.is_premium = True

        expiry = self.premium_expiry
        if expiry:
            if isinstance(expiry, date) and not isinstance(expiry, datetime):
                expiry = datetime.combine(expiry, time.max)
            if timezone.is_naive(expiry):
                expiry = timezone.make_aware(expiry, timezone.get_current_timezone())

        if expiry and expiry > now:
            self.premium_expiry = expiry + timedelta(days=days)
        else:
            self.premium_expiry = now + timedelta(days=days)

        self.save()
        return self.premium_expiry

class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    title = models.CharField(max_length=255)
    body = models.TextField()
    type = models.CharField(max_length=50) # 'match', 'message', 'system', 'verification'
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    related_id = models.IntegerField(null=True, blank=True)

    def __str__(self):
        return f"{self.user} - {self.title}"
