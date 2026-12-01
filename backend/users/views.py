
from rest_framework import generics, permissions, status, views
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView
from .serializers import RegisterSerializer, UserSerializer, MyTokenObtainPairSerializer
from .models import User
from reports.models import Report
from payments.models import PaymentRequest
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from reports.serializers import ReportSerializer
from payments.serializers import PaymentRequestSerializer
from datetime import date, timedelta

class MyTokenObtainPairView(TokenObtainPairView):
    serializer_class = MyTokenObtainPairSerializer

class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = (permissions.AllowAny,)
    serializer_class = RegisterSerializer

class UserDetailView(generics.RetrieveAPIView):
    serializer_class = UserSerializer
    permission_classes = (permissions.IsAuthenticated,)

    def get_object(self):
        return self.request.user

from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from rest_framework_simplejwt.tokens import RefreshToken

class GoogleLoginView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        token = request.data.get('token')
        try:
            # Verify token (allow both Web and Android clients)
            idinfo = id_token.verify_oauth2_token(token, google_requests.Request(), None)
            
            allowed_clients = [
                "907842385473-m4o5usepc70enftf6heo2dmuctns2hdd.apps.googleusercontent.com", # Web
                "907842385473-f20alj9atrbj1aet5um09geeb8c7sf8p.apps.googleusercontent.com"  # Android
            ]
            
            if idinfo['aud'] not in allowed_clients:
                 raise ValueError('Could not verify audience.')

            email = idinfo['email']
            first_name = (idinfo.get('given_name') or '').strip()

            user, created = User.objects.get_or_create(email=email)
            if created:
                user.first_name = first_name
                user.set_unusable_password()
                user.save()

            if user.status in ('perm_banned', 'temp_banned'):
                return Response({'error': 'Your account has been suspended.'}, status=403)

            is_profile_complete = bool(user.is_staff or user.is_superuser)
            try:
                from profiles.models import Profile
                profile, _ = Profile.objects.get_or_create(user=user)
                if not profile.first_name and first_name:
                    profile.first_name = first_name
                    profile.save()
                if not is_profile_complete:
                    is_profile_complete = profile.is_complete
            except Exception:
                pass

            refresh = RefreshToken.for_user(user)
            return Response({
                'refresh': str(refresh),
                'access': str(refresh.access_token),
                'user_id': user.id,
                'is_staff': user.is_staff,
                'is_superuser': user.is_superuser,
                'is_profile_complete': is_profile_complete,
            })
        except ValueError:
            return Response({'error': 'Invalid token'}, status=400)

class UserDeleteView(views.APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def delete(self, request):
        user = request.user
        from matches.models import Match
        Match.objects.filter(users=user).delete()
        user.delete()
        return Response({"status": "deleted"}, status=status.HTTP_204_NO_CONTENT)

# --- Admin API Views ---

class IsAdminUser(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user and (request.user.is_staff or request.user.is_superuser)

class AdminUserListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]
    serializer_class = UserSerializer
    queryset = User.objects.all().order_by('-date_joined')

class AdminBanUserView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]

    def post(self, request, pk):
        try:
            user = User.objects.get(pk=pk)
            if user.id == request.user.id:
                return Response({"error": "Cannot ban yourself."}, status=400)
            if user.is_superuser:
                return Response({"error": "Cannot ban a superuser account."}, status=403)
            user.status = 'perm_banned'
            user.is_active = False
            user.save()
            return Response({"status": "banned"})
        except User.DoesNotExist:
            return Response(status=404)

class AdminUnbanUserView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]

    def post(self, request, pk):
        try:
            user = User.objects.get(pk=pk)
            user.status = 'active'
            user.is_active = True
            user.save()
            return Response({"status": "unbanned"})
        except User.DoesNotExist:
            return Response(status=404)

class AdminReportListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]
    serializer_class = ReportSerializer
    queryset = Report.objects.all().order_by('-created_at')

class AdminResolveReportView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]

    def post(self, request, pk):
        try:
            report = Report.objects.get(pk=pk)
            report.resolved = True
            report.resolution_notes = request.data.get('notes', 'Resolved by admin')
            report.save()
            return Response({"status": "resolved"})
        except Report.DoesNotExist:
            return Response(status=404)

class AdminPaymentListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]
    serializer_class = PaymentRequestSerializer
    queryset = PaymentRequest.objects.all().order_by('-created_at')

def _create_and_push_notification(user, title, body, notif_type='system', related_id=None):
    from django.db import transaction
    from .models import Notification

    Notification.objects.create(
        user=user,
        title=title,
        body=body,
        type=notif_type,
        related_id=related_id,
        is_read=False
    )

    def _push_ws():
        try:
            from channels.layers import get_channel_layer
            from asgiref.sync import async_to_sync
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f"user_{user.id}",
                    {
                        "type": "system_notification",
                        "title": title,
                        "body": body,
                        "notification_type": notif_type,
                    }
                )
        except Exception:
            pass

    transaction.on_commit(_push_ws)


class AdminApprovePaymentView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]

    def post(self, request, pk):
        with transaction.atomic():
            try:
                payment = PaymentRequest.objects.select_for_update().select_related('user', 'plan').get(pk=pk)
            except PaymentRequest.DoesNotExist:
                return Response(status=404)

            if payment.status != 'pending':
                return Response({"error": "Payment has already been processed."}, status=400)

            payment.status = 'approved'
            payment.save()

            user = payment.user
            user.activate_subscription(payment.plan.duration_days, payment.plan.name)

            _create_and_push_notification(
                user=user,
                title=f"{payment.plan.name} Activated! 🎉",
                body=f"Your {payment.plan.name} plan ({payment.plan.duration_days} days) is now active.",
                notif_type="payment",
            )

            return Response({"status": "approved"})

class AdminRejectPaymentView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]

    def post(self, request, pk):
        with transaction.atomic():
            try:
                payment = PaymentRequest.objects.select_for_update().select_related('user', 'plan').get(pk=pk)
            except PaymentRequest.DoesNotExist:
                return Response(status=404)

            if payment.status != 'pending':
                return Response({"error": "Payment has already been processed."}, status=400)

            payment.status = 'rejected'
            payment.save()

            _create_and_push_notification(
                user=payment.user,
                title="Payment Verification Rejected",
                body=f"Your payment proof for {payment.plan.name} could not be verified. Please contact support or submit clear proof.",
                notif_type="payment",
            )

            return Response({"status": "rejected"})

# ----------------- ANALYTICS & VERIFICATION -----------------

class AdminStatsView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]

    def get(self, request):
        now = timezone.now()
        today = timezone.localdate()
        total_users = User.objects.count()
        new_users_today = User.objects.filter(date_joined__date=today).count()
        premium_users = User.objects.filter(
            Q(is_premium=True) | Q(tier__in=['gold', 'platinum'])
        ).filter(
            Q(premium_expiry__isnull=True) | Q(premium_expiry__gte=now)
        ).count()
        pending_reports = Report.objects.filter(resolved=False).count()
        pending_payments = PaymentRequest.objects.filter(status='pending').count()
        
        from profiles.models import Profile
        verified_users = Profile.objects.filter(is_verified=True).count()
        pending_verifications = Profile.objects.filter(verification_status='pending').count()
        
        # Revenue Calculation
        total_revenue = 0
        approved_payments = PaymentRequest.objects.filter(status='approved').select_related('plan')
        for p in approved_payments:
            total_revenue += float(p.plan.price)
            
        # Gender Split
        males = Profile.objects.filter(gender='male').count()
        females = Profile.objects.filter(gender='female').count()

        return Response({
            "total_users": total_users,
            "new_users_today": new_users_today,
            "premium_users": premium_users,
            "pending_reports": pending_reports,
            "pending_payments": pending_payments,
            "verified_users": verified_users,
            "pending_verifications": pending_verifications,
            "total_revenue": total_revenue,
            "gender_split": {"male": males, "female": females}
        })


class AdminServerHealthView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]

    def get(self, request):
        from .server_metrics import collect_server_health
        return Response(collect_server_health())

class RequestVerificationView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]
    
    def post(self, request):
        user = request.user
        
        if not user.has_active_premium:
             return Response({"error": "Blue Tick verification is for Premium users only."}, status=403)

        from profiles.models import Profile
        profile, _ = Profile.objects.get_or_create(user=user)
        
        if profile.verification_status == 'verified':
            return Response({"error": "Already verified"}, status=400)
        if profile.verification_status == 'pending':
            return Response({"error": "Verification request already pending"}, status=400)
             
        image = request.FILES.get('image')
        if not image:
             return Response({"error": "Image required"}, status=400)
             
        profile.verification_image = image
        profile.verification_status = 'pending'
        profile.save()
        
        return Response({"status": "submitted"})

class AdminVerificationListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]
    # Simple serializer for list
    from profiles.serializers import ProfileSerializer
    serializer_class = ProfileSerializer
    
    def get_queryset(self):
        from profiles.models import Profile
        return Profile.objects.filter(verification_status='pending').select_related('user').order_by('-updated_at')

class AdminVerifyUserView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUser]
    
    def post(self, request, pk):
        action = request.data.get('action') # approve, reject
        from profiles.models import Profile
        try:
            profile = Profile.objects.select_related('user').get(pk=pk)
            if action == 'approve':
                profile.is_verified = True
                profile.verification_status = 'verified'
                _create_and_push_notification(
                    user=profile.user,
                    title="You are Verified! ☑️",
                    body="Congratulations! Your profile has been verified by our team.",
                    notif_type="verification",
                )
            elif action == 'reject':
                profile.is_verified = False
                profile.verification_status = 'rejected'
                _create_and_push_notification(
                    user=profile.user,
                    title="Verification Failed ⚠️",
                    body="Your verification request was rejected. Please try again with a clear photo.",
                    notif_type="verification",
                )
            else:
                return Response({"error": "Invalid verification action."}, status=400)
            profile.save()
            return Response({"status": "success"})
        except Profile.DoesNotExist:
            return Response(status=404)

class NotificationListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    from .serializers import NotificationSerializer
    serializer_class = NotificationSerializer
    
    def get_queryset(self):
        from .models import Notification
        return Notification.objects.filter(user=self.request.user).order_by('-created_at')[:30]

    def list(self, request, *args, **kwargs):
        from .models import Notification
        resp = super().list(request, *args, **kwargs)
        unread_count = Notification.objects.filter(user=request.user, is_read=False).count()
        resp['X-Unread-Notifications'] = str(unread_count)
        return resp


class NotificationMarkReadView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from .models import Notification
        notif_id = request.data.get('id')
        if notif_id is not None:
            try:
                notif_id = int(notif_id)
            except (TypeError, ValueError):
                return Response({"error": "Invalid notification id."}, status=400)
            updated = Notification.objects.filter(
                pk=notif_id,
                user=request.user,
                is_read=False
            ).update(is_read=True)
        else:
            updated = Notification.objects.filter(
                user=request.user,
                is_read=False
            ).update(is_read=True)

        remaining = Notification.objects.filter(user=request.user, is_read=False).count()
        return Response({"status": "ok", "updated": updated, "unread_count": remaining})


class NotificationDeleteView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        from .models import Notification
        deleted, _ = Notification.objects.filter(pk=pk, user=request.user).delete()
        if not deleted:
            return Response({"error": "Notification not found."}, status=404)
        remaining = Notification.objects.filter(user=request.user, is_read=False).count()
        return Response({"status": "deleted", "unread_count": remaining})


class NotificationClearView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from .models import Notification
        deleted, _ = Notification.objects.filter(user=request.user).delete()
        return Response({"status": "cleared", "deleted": deleted, "unread_count": 0})
