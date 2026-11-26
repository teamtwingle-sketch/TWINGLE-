from django.db import migrations


def enforce_free_swipe_limit_6(apps, schema_editor):
    User = apps.get_model('users', 'User')
    User.objects.filter(is_premium=False, tier='normal', daily_swipe_limit__gt=6).update(daily_swipe_limit=6)
    User.objects.filter(is_premium=False, tier='normal', daily_back_swipe_limit__gt=6).update(daily_back_swipe_limit=6)


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0008_alter_user_daily_swipe_limit'),
    ]

    operations = [
        migrations.RunPython(enforce_free_swipe_limit_6, noop_reverse),
    ]
