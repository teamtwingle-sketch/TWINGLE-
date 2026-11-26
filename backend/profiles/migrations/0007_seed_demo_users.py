from django.db import migrations


def seed_demo_users(apps, schema_editor):
    from profiles.demo_users import ensure_demo_users

    User = apps.get_model('users', 'User')
    Profile = apps.get_model('profiles', 'Profile')
    Interest = apps.get_model('profiles', 'Interest')
    UserPhoto = apps.get_model('profiles', 'UserPhoto')

    ensure_demo_users(
        user_model=User,
        profile_model=Profile,
        interest_model=Interest,
        photo_model=UserPhoto,
    )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('profiles', '0006_profile_instagram_handle'),
        ('users', '0008_alter_user_daily_swipe_limit'),
    ]

    operations = [
        migrations.RunPython(seed_demo_users, noop_reverse),
    ]
