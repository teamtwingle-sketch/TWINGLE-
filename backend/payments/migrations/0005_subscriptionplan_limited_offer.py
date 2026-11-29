from decimal import Decimal
from django.db import migrations, models


def set_gold_limited_offer(apps, schema_editor):
    SubscriptionPlan = apps.get_model('payments', 'SubscriptionPlan')
    gold = SubscriptionPlan.objects.filter(name__iexact='Gold').first()
    if gold:
        gold.price = Decimal('30.00')
        gold.original_price = Decimal('60.00')
        gold.offer_label = 'Limited Offer'
        gold.save(update_fields=['price', 'original_price', 'offer_label'])
    else:
        SubscriptionPlan.objects.create(
            name='Gold',
            price=Decimal('30.00'),
            original_price=Decimal('60.00'),
            offer_label='Limited Offer',
            duration_days=30,
            description='60 swipes/day, rewind, no ads',
        )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('payments', '0004_couponcode_alter_paymentrequest_screenshot'),
    ]

    operations = [
        migrations.AddField(
            model_name='subscriptionplan',
            name='original_price',
            field=models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True),
        ),
        migrations.AddField(
            model_name='subscriptionplan',
            name='offer_label',
            field=models.CharField(blank=True, default='', max_length=50),
        ),
        migrations.RunPython(set_gold_limited_offer, noop_reverse),
    ]
