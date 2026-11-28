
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
            first_name = idinfo.get('given_name', 'User')

            user, created = User.objects.get_or_create(email=email)
            if created:
                user.first_name = first_name
                user.set_unusable_password()
                user.save()

            if user.status in ('perm_banned', 'temp_banned'):
                return Response({'error': 'Your account has been suspended.'}, status=403)

            try:
                from profiles.models import Profile
                profile, _ = Profile.objects.get_or_create(user=user)
                if not profile.first_name and first_name:
                    profile.first_name = first_name
                    profile.save()
            except Exception:
                pass

            refresh = RefreshToken.for_user(user)
            return Response({
                'refresh': str(refresh),
                'access': str(refresh.access_token),
                'user_id': user.id,
                'is_staff': user.is_staff,
                'is_superuser': user.is_superuser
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

            from .models import Notification
            Notification.objects.create(
                user=user,
                title=f"{payment.plan.name} Activated! 🎉",
                body=f"Your {payment.plan.name} plan ({payment.plan.duration_days} days) is now active.",
                type="system",
                is_read=False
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

            from .models import Notification
            Notification.objects.create(
                user=payment.user,
                title="Payment Verification Rejected",
                body=f"Your payment proof for {payment.plan.name} could not be verified. Please contact support or submit clear proof.",
                type="system",
                is_read=False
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
        from .models import Notification
        try:
            profile = Profile.objects.get(pk=pk)
            if action == 'approve':
                profile.is_verified = True
                profile.verification_status = 'verified'
                Notification.objects.create(
                    user=profile.user,
                    title="You are Verified! ☑️",
                    body="Congratulations! Your profile has been verified by our team.",
                    type="verification",
                    is_read=False
                )
            elif action == 'reject':
                profile.is_verified = False
                profile.verification_status = 'rejected'
                Notification.objects.create(
                    user=profile.user,
                    title="Verification Failed ⚠️",
                    body="Your verification request was rejected. Please try again with a clear photo.",
                    type="verification",
                    is_read=False
                )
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
        # Return last 20 notifications
        return Notification.objects.filter(user=self.request.user).order_by('-created_at')[:20]
