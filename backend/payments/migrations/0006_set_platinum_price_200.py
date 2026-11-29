from decimal import Decimal
from django.db import migrations


def set_platinum_price_200(apps, schema_editor):
    SubscriptionPlan = apps.get_model('payments', 'SubscriptionPlan')
    platinum = SubscriptionPlan.objects.filter(name__iexact='Platinum').first()
    if platinum:
        platinum.price = Decimal('200.00')
        platinum.save(update_fields=['price'])
    else:
        SubscriptionPlan.objects.create(
            name='Platinum',
            price=Decimal('200.00'),
            duration_days=90,
            description='Unlimited swipes, priority likes, profile boost',
        )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('payments', '0005_subscriptionplan_limited_offer'),
    ]

    operations = [
        migrations.RunPython(set_platinum_price_200, noop_reverse),
    ]
