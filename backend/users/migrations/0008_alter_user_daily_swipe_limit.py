from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0007_alter_notification_id_alter_user_id'),
    ]

    operations = [
        migrations.AlterField(
            model_name='user',
            name='daily_swipe_limit',
            field=models.IntegerField(default=6),
        ),
    ]
