
from datetime import date
import io
import mimetypes
import os
import uuid
from django.db import models
from django.conf import settings
from django.core.files.base import ContentFile

class Interest(models.Model):
    name = models.CharField(max_length=50, unique=True)
    
    def __str__(self):
        return self.name

class Profile(models.Model):
    GENDER_CHOICES = (
        ('male', 'Male'),
        ('female', 'Female'),
        ('other', 'Other'),
    )
    
    INTERESTED_IN_CHOICES = (
        ('male', 'Male'),
        ('female', 'Female'),
        ('all', 'All'),
    )
    
    DISTRICT_CHOICES = (
        ('alappuzha', 'Alappuzha'),
        ('ernakulam', 'Ernakulam'),
        ('idukki', 'Idukki'),
        ('kannur', 'Kannur'),
        ('kasaragod', 'Kasaragod'),
        ('kollam', 'Kollam'),
        ('kottayam', 'Kottayam'),
        ('kozhikode', 'Kozhikode'),
        ('malappuram', 'Malappuram'),
        ('palakkad', 'Palakkad'),
        ('pathanamthitta', 'Pathanamthitta'),
        ('thiruvananthapuram', 'Thiruvananthapuram'),
        ('thrissur', 'Thrissur'),
        ('wayanad', 'Wayanad'),
    )
    
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='profile')
    first_name = models.CharField(max_length=50, blank=True) 
    dob = models.DateField(null=True, blank=True) 
    age = models.IntegerField(editable=False, null=True) 
    gender = models.CharField(max_length=10, choices=GENDER_CHOICES, null=True, blank=True)
    interested_in = models.CharField(max_length=10, choices=INTERESTED_IN_CHOICES, null=True, blank=True)
    
    district = models.CharField(max_length=20, choices=DISTRICT_CHOICES, default='ernakulam')
    height_cm = models.IntegerField(null=True, blank=True)
    
    # Intents (stored as comma-separated string or use a M2M if strict normalized)
    # Using JSONField to store multiple choices simply (requires a specific way to filter on SQLite, but works)
    # Actually, let's use a Simple M2M for RelationshipIntent
    
    # Verification
    VERIFICATION_STATUS = (
        ('none', 'None'),
        ('pending', 'Pending'),
        ('verified', 'Verified'),
        ('rejected', 'Rejected'),
    )
    verification_status = models.CharField(max_length=10, choices=VERIFICATION_STATUS, default='none')
    verification_image = models.ImageField(upload_to='verification/', null=True, blank=True)
    is_verified = models.BooleanField(default=False)

    bio = models.TextField(blank=True, max_length=500)
    instagram_handle = models.CharField(max_length=50, blank=True, default='')
    
    interests = models.ManyToManyField(Interest, blank=True)
    
    # Store intents as a simple list for matching
    relationship_intents = models.JSONField(default=list) 
    # e.g. ["marriage", "serious_dating"]

    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.first_name} ({self.user.email})"

    @property
    def missing_required_fields(self):
        missing = []
        if not (self.first_name and self.first_name.strip()):
            missing.append('first_name')
        if not self.dob:
            missing.append('dob')
        if not self.gender:
            missing.append('gender')
        if not self.interested_in:
            missing.append('interested_in')
        if not self.relationship_intents or len(self.relationship_intents) == 0:
            missing.append('relationship_intents')
        if not self.user.photos.exists():
            missing.append('photos')
        return missing

    @property
    def is_complete(self):
        return len(self.missing_required_fields) == 0

    def save(self, *args, **kwargs):
        if self.dob:
            today = date.today()
            self.age = today.year - self.dob.year - ((today.month, today.day) < (self.dob.month, self.dob.day))
        has_new_verif = bool(self.verification_image and not self.verification_image._committed)
        super().save(*args, **kwargs)
        if has_new_verif and self.verification_image:
            persist_field_file(self.verification_image)


class StoredMedia(models.Model):
    path = models.CharField(max_length=500, unique=True, db_index=True)
    content_type = models.CharField(max_length=100, default='image/jpeg')
    data = models.BinaryField()
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.path


def _guess_content_type(filename, fallback='application/octet-stream'):
    ext = os.path.splitext(filename or '')[1].lower()
    if ext in ('.jpg', '.jpeg'):
        return 'image/jpeg'
    if ext == '.png':
        return 'image/png'
    if ext == '.webp':
        return 'image/webp'
    if ext == '.gif':
        return 'image/gif'
    guessed, _ = mimetypes.guess_type(filename or '')
    return guessed or fallback


def persist_uploaded_bytes(rel_path, raw_bytes, content_type=None):
    """Persist uploaded media bytes in StoredMedia so ephemeral container disks can restore them."""
    if not rel_path or not raw_bytes:
        return
    clean_path = str(rel_path).lstrip('/')
    try:
        StoredMedia.objects.update_or_create(
            path=clean_path,
            defaults={
                'data': raw_bytes,
                'content_type': content_type or _guess_content_type(clean_path, 'image/jpeg'),
            },
        )
    except Exception as e:
        print(f"Error persisting media in DB: {e}")


def persist_field_file(field_file):
    """Read bytes from an already-committed FileField/ImageField and save into StoredMedia."""
    if not field_file or not getattr(field_file, 'name', None):
        return
    try:
        if field_file.storage.exists(field_file.name):
            with field_file.storage.open(field_file.name, 'rb') as fh:
                raw_bytes = fh.read()
        else:
            field_file.open('rb')
            raw_bytes = field_file.read()
            field_file.close()
        persist_uploaded_bytes(field_file.name, raw_bytes)
    except Exception as e:
        print(f"Error reading field file for DB backup: {e}")


class UserPhoto(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='photos')
    image = models.ImageField(upload_to='profile_photos/')
    is_primary = models.BooleanField(default=False)
    is_approved = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"Photo for {self.user.email}"

    def save(self, *args, **kwargs):
        persisted_bytes = None
        persisted_ct = 'image/jpeg'

        if self.image and not self.image._committed:
            from PIL import Image, ImageOps

            try:
                try:
                    self.image.seek(0)
                except Exception:
                    pass
                raw_bytes = self.image.read()
            except Exception as e:
                print(f"Error reading uploaded photo: {e}")
                raw_bytes = b''

            if raw_bytes:
                try:
                    img = Image.open(io.BytesIO(raw_bytes))
                    img = ImageOps.exif_transpose(img)
                    if img.mode in ('RGBA', 'LA', 'P'):
                        img = img.convert('RGB')
                    img.thumbnail((1000, 1000), Image.Resampling.LANCZOS)

                    output = io.BytesIO()
                    img.save(output, format='JPEG', quality=82, optimize=True)
                    persisted_bytes = output.getvalue()
                    persisted_ct = 'image/jpeg'
                    filename = f"photo_{uuid.uuid4().hex[:12]}.jpg"
                    self.image.save(filename, ContentFile(persisted_bytes), save=False)
                except Exception as e:
                    print(f"Error compressing image, saving raw: {e}")
                    ext = os.path.splitext(os.path.basename(self.image.name or ''))[1].lower() or '.jpg'
                    filename = f"photo_{uuid.uuid4().hex[:12]}{ext}"
                    persisted_bytes = raw_bytes
                    persisted_ct = _guess_content_type(filename, 'image/jpeg')
                    self.image.save(filename, ContentFile(persisted_bytes), save=False)

        super().save(*args, **kwargs)

        if persisted_bytes and self.image and self.image.name:
            persist_uploaded_bytes(self.image.name, persisted_bytes, content_type=persisted_ct)
