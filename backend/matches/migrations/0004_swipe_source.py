from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('matches', '0003_alter_match_id_alter_swipe_id'),
    ]

    operations = [
        migrations.AddField(
            model_name='swipe',
            name='source',
            field=models.CharField(choices=[('discovery', 'Discovery'), ('explore', 'Explore')], default='discovery', max_length=20),
        ),
    ]
