import datetime
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0009_enforce_free_swipe_limit_6'),
    ]

    operations = [
        migrations.AddField(
            model_name='user',
            name='explore_daily_swipe_limit',
            field=models.IntegerField(default=17),
        ),
        migrations.AddField(
            model_name='user',
            name='explore_swipes_today',
            field=models.IntegerField(default=0),
        ),
        migrations.AddField(
            model_name='user',
            name='last_explore_swipe_date',
            field=models.DateField(auto_now_add=True, default=datetime.date(2026, 11, 30)),
            preserve_default=False,
        ),
    ]
