from datetime import date
from pathlib import Path
import shutil

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import transaction


DEMO_ASSETS_DIR = Path(__file__).resolve().parent / 'demo_assets'

DEMO_PROFILES = [
    {
        'email': 'demo.diya@twingle.online',
        'first_name': 'Diya',
        'dob': date(2004, 3, 14),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'ernakulam',
        'height_cm': 164,
        'bio': 'Gym mornings, late-night Kochi drives, and good playlists. Looking for someone with genuine positive energy.',
        'relationship_intents': ['Serious Dating', 'Casual'],
        'interests': ['Fitness', 'Music', 'Travel'],
        'photo_filename': 'demo_diya.jpg',
    },
    {
        'email': 'demo.ananya@twingle.online',
        'first_name': 'Ananya',
        'dob': date(2002, 7, 19),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'thrissur',
        'height_cm': 162,
        'bio': 'Traditions, warm filter coffee, and slow rainy evenings. Tell me your favorite sadya spot in Thrissur.',
        'relationship_intents': ['Marriage', 'Serious Dating'],
        'interests': ['Cooking', 'Photography', 'Reading'],
        'photo_filename': 'demo_ananya.jpg',
    },
    {
        'email': 'demo.aisha@twingle.online',
        'first_name': 'Aisha',
        'dob': date(2003, 1, 25),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'kozhikode',
        'height_cm': 160,
        'bio': 'UI designer by day, Kozhikode foodie by night. Big fan of honest conversations and sea breeze walks.',
        'relationship_intents': ['Marriage', 'Serious Dating'],
        'interests': ['Tech', 'Food', 'Photography'],
        'photo_filename': 'demo_aisha.jpg',
    },
    {
        'email': 'demo.meera@twingle.online',
        'first_name': 'Meera',
        'dob': date(2002, 9, 8),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'kottayam',
        'height_cm': 165,
        'bio': 'Always first on the dance floor at weddings. Love live music, road trips, and spontaneous coffee plans.',
        'relationship_intents': ['Serious Dating', 'Friendship'],
        'interests': ['Dancing', 'Music', 'Movies'],
        'photo_filename': 'demo_meera.jpg',
    },
    {
        'email': 'demo.fathima@twingle.online',
        'first_name': 'Fathima',
        'dob': date(2004, 6, 11),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'malappuram',
        'height_cm': 159,
        'bio': 'Calm vibe, bookstore regular, and home chef. Seeking someone kind, loyal, and family-oriented.',
        'relationship_intents': ['Marriage', 'Serious Dating'],
        'interests': ['Reading', 'Cooking', 'Travel'],
        'photo_filename': 'demo_fathima.jpg',
    },
    {
        'email': 'demo.hana@twingle.online',
        'first_name': 'Hana',
        'dob': date(2003, 11, 2),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'kannur',
        'height_cm': 161,
        'bio': 'Muzhappilangad beach sunsets, monsoon chai, and candid photography. Swipe right if you love travel stories.',
        'relationship_intents': ['Serious Dating', 'Marriage'],
        'interests': ['Travel', 'Photography', 'Food'],
        'photo_filename': 'demo_hana.jpg',
    },
    {
        'email': 'demo.sneha@twingle.online',
        'first_name': 'Sneha',
        'dob': date(2005, 4, 27),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'thiruvananthapuram',
        'height_cm': 163,
        'bio': 'Final-year college student balancing campus life with Malayalam cinema and Kovalam sunset rides.',
        'relationship_intents': ['Friendship', 'Serious Dating'],
        'interests': ['Movies', 'Tech', 'Music'],
        'photo_filename': 'demo_sneha.jpg',
    },
    {
        'email': 'demo.lakshmi@twingle.online',
        'first_name': 'Lakshmi',
        'dob': date(2001, 2, 16),
        'gender': 'female',
        'interested_in': 'all',
        'district': 'ernakulam',
        'height_cm': 166,
        'bio': "Infopark product analyst who escapes to Munnar hills on weekends. Let's grab cold brew after work!",
        'relationship_intents': ['Serious Dating', 'Marriage'],
        'interests': ['Tech', 'Travel', 'Movies'],
        'photo_filename': 'demo_lakshmi.jpg',
    },
]

DEMO_EMAIL_SET = frozenset(item['email'] for item in DEMO_PROFILES)


def is_demo_user(user):
    """Return True if the given user object is one of the built-in demo profiles."""
    return bool(user and getattr(user, 'email', None) in DEMO_EMAIL_SET)


def _calc_age(dob):
    today = date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def ensure_demo_photo_files():
    """Copy tracked demo photos into MEDIA_ROOT/profile_photos if missing (e.g. after ephemeral deploys)."""
    media_root = getattr(settings, 'MEDIA_ROOT', None)
    if not media_root:
        return

    dest_dir = Path(media_root) / 'profile_photos'
    for item in DEMO_PROFILES:
        filename = item['photo_filename']
        src = DEMO_ASSETS_DIR / filename
        dst = dest_dir / filename
        if not dst.exists() and src.exists():
            dest_dir.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)


def ensure_demo_users(user_model=None, profile_model=None, interest_model=None, photo_model=None):
    """Ensure all 8 demo users, their profiles, interests, and primary photos exist idempotently."""
    ensure_demo_photo_files()

    if user_model is None:
        from users.models import User as user_model
    if profile_model is None:
        from profiles.models import Profile as profile_model
    if interest_model is None:
        from profiles.models import Interest as interest_model
    if photo_model is None:
        from profiles.models import UserPhoto as photo_model

    # Fast path on live requests when all demo users and photos already exist.
    existing_users = user_model.objects.filter(email__in=DEMO_EMAIL_SET).count()
    existing_photos = photo_model.objects.filter(user__email__in=DEMO_EMAIL_SET).count()
    if existing_users == len(DEMO_PROFILES) and existing_photos >= len(DEMO_PROFILES):
        return

    with transaction.atomic():
        interest_cache = {}
        for item in DEMO_PROFILES:
            for interest_name in item['interests']:
                if interest_name not in interest_cache:
                    interest_obj, _ = interest_model.objects.get_or_create(name=interest_name)
                    interest_cache[interest_name] = interest_obj

        for item in DEMO_PROFILES:
            demo_user = user_model.objects.filter(email=item['email']).first()
            if not demo_user:
                demo_user = user_model.objects.create(
                    email=item['email'],
                    first_name=item['first_name'],
                    status='active',
                    tier='normal',
                    is_premium=False,
                    is_active=True,
                    daily_swipe_limit=6,
                    daily_back_swipe_limit=6,
                    password=make_password(None),
                )
            elif demo_user.status != 'active' or not demo_user.is_active:
                demo_user.status = 'active'
                demo_user.is_active = True
                demo_user.save(update_fields=['status', 'is_active'])

            age_val = _calc_age(item['dob'])
            profile_defaults = {
                'first_name': item['first_name'],
                'dob': item['dob'],
                'age': age_val,
                'gender': item['gender'],
                'interested_in': item['interested_in'],
                'district': item['district'],
                'height_cm': item['height_cm'],
                'bio': item['bio'],
                'relationship_intents': item['relationship_intents'],
                'instagram_handle': '',
                'verification_status': 'none',
                'is_verified': False,
            }
            profile = profile_model.objects.filter(user=demo_user).first()
            if not profile:
                profile = profile_model.objects.create(user=demo_user, **profile_defaults)
            else:
                changed = False
                for field, value in profile_defaults.items():
                    if getattr(profile, field, None) != value:
                        setattr(profile, field, value)
                        changed = True
                if changed:
                    profile.save()

            profile.interests.set([interest_cache[name] for name in item['interests']])

            rel_path = f"profile_photos/{item['photo_filename']}"
            photo = photo_model.objects.filter(user=demo_user).first()
            if not photo:
                photo_model.objects.create(
                    user=demo_user,
                    image=rel_path,
                    is_primary=True,
                    is_approved=True,
                )
            else:
                photo_changed = False
                if getattr(photo.image, 'name', '') != rel_path:
                    photo.image = rel_path
                    photo_changed = True
                if not photo.is_primary or not photo.is_approved:
                    photo.is_primary = True
                    photo.is_approved = True
                    photo_changed = True
                if photo_changed:
                    photo.save()
