from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.conf import settings
from .models import Profile, UserPhoto, StoredMedia

@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        Profile.objects.create(user=instance)

@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def save_user_profile(sender, instance, **kwargs):
    if hasattr(instance, 'profile'):
        instance.profile.save()

@receiver(post_delete, sender=UserPhoto)
def cleanup_deleted_photo(sender, instance, **kwargs):
    image_name = getattr(instance.image, 'name', '') if instance.image else ''
    if not image_name:
        return
    clean_path = image_name.lstrip('/')
    StoredMedia.objects.filter(path=clean_path).delete()
    try:
        # Preserve demo image files if referenced by demo accounts
        from .demo_users import is_demo_user
        if not is_demo_user(instance.user):
            instance.image.delete(save=False)
    except Exception:
        pass
