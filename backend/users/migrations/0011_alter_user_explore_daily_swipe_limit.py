from django.db import migrations, models


def update_free_explore_limit_22(apps, schema_editor):
    User = apps.get_model('users', 'User')
    User.objects.filter(
        is_premium=False,
        tier='normal',
        explore_daily_swipe_limit=17,
    ).update(explore_daily_swipe_limit=22)


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0010_user_explore_swipe_limits'),
    ]

    operations = [
        migrations.AlterField(
            model_name='user',
            name='explore_daily_swipe_limit',
            field=models.IntegerField(default=22),
        ),
        migrations.RunPython(update_free_explore_limit_22, noop_reverse),
    ]
