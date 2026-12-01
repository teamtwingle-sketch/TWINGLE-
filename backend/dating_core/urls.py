
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from users.views import (
    RegisterView, UserDetailView, MyTokenObtainPairView, UserDeleteView, GoogleLoginView,
    AdminStatsView, AdminServerHealthView, AdminUserListView, AdminBanUserView, AdminUnbanUserView,
    AdminReportListView, AdminResolveReportView,
    AdminPaymentListView, AdminApprovePaymentView, AdminRejectPaymentView,
    RequestVerificationView, AdminVerificationListView, AdminVerifyUserView,
    NotificationListView, NotificationMarkReadView, NotificationDeleteView, NotificationClearView
)
from profiles.views import ProfileDetailView, PublicProfileDetailView, InterestListView, UserPhotoViewSet
from django.views.generic import TemplateView
from matches.views import DiscoveryView, ExploreUsersView, SwipeView, MatchListView, SentLikesView, UndoSwipeView, ReceivedLikesView
from chat.views import ChatViewSet, ChatListView, TypingView, CallViewSet, PublicChatViewSet
from payments.views import SubscriptionPlanListView, PaymentRequestCreateView, MyPaymentStatusView, RedeemCouponView
from reports.views import ReportCreateView, BlockCreateView
from rest_framework.routers import DefaultRouter

router = DefaultRouter()
router.register(r'photos', UserPhotoViewSet, basename='photo')
router.register(r'messages', ChatViewSet, basename='message')
router.register(r'calls', CallViewSet, basename='calls')
router.register(r'public-chat', PublicChatViewSet, basename='public_chat')

urlpatterns = [
    path('admin/', admin.site.urls),
    
    # Auth
    path('api/auth/register/', RegisterView.as_view(), name='auth_register'),
    path('api/auth/login/', MyTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/auth/me/', UserDetailView.as_view(), name='auth_me'),
    path('api/auth/delete/', UserDeleteView.as_view(), name='auth_delete'),
    path('api/auth/google/', GoogleLoginView.as_view(), name='auth_google'),
    path('api/notifications/', NotificationListView.as_view(), name='notifications'),
    path('api/notifications/mark-read/', NotificationMarkReadView.as_view(), name='notifications_mark_read'),
    path('api/notifications/clear/', NotificationClearView.as_view(), name='notifications_clear'),
    path('api/notifications/<int:pk>/', NotificationDeleteView.as_view(), name='notification_delete'),

    # Admin Dashboard API
    path('api/admin/stats/', AdminStatsView.as_view()),
    path('api/admin/server-health/', AdminServerHealthView.as_view()),
    path('api/admin/users/', AdminUserListView.as_view()),
    path('api/admin/users/<int:pk>/ban/', AdminBanUserView.as_view()),
    path('api/admin/users/<int:pk>/unban/', AdminUnbanUserView.as_view()),
    path('api/admin/reports/', AdminReportListView.as_view()),
    path('api/admin/reports/<int:pk>/resolve/', AdminResolveReportView.as_view()),
    path('api/admin/payments/', AdminPaymentListView.as_view()),
    path('api/admin/payments/<int:pk>/approve/', AdminApprovePaymentView.as_view()),
    path('api/admin/payments/<int:pk>/reject/', AdminRejectPaymentView.as_view()),
    
    # Verification
    path('api/verification/request/', RequestVerificationView.as_view()),
    path('api/admin/verification/', AdminVerificationListView.as_view()),
    path('api/admin/verification/<int:pk>/verify/', AdminVerifyUserView.as_view()),

    # Profile
    path('api/profile/', ProfileDetailView.as_view(), name='profile_detail'),
    path('api/profile/<int:user_id>/', PublicProfileDetailView.as_view(), name='public_profile'),
    path('api/interests/', InterestListView.as_view(), name='interest_list'),
    
    # Discovery & Swiping
    path('api/discovery/', DiscoveryView.as_view(), name='discovery'),
    path('api/explore/', ExploreUsersView.as_view(), name='explore'),
    path('api/swipe/', SwipeView.as_view(), name='swipe'),
    path('api/swipe/undo/', UndoSwipeView.as_view(), name='swipe_undo'),
    path('api/matches/', MatchListView.as_view(), name='match_list'),
    path('api/matches/sent/', SentLikesView.as_view(), name='sent_likes'),
    path('api/matches/received/', ReceivedLikesView.as_view(), name='received_likes'),
    # Payments
    path('api/plans/', SubscriptionPlanListView.as_view(), name='plan_list'),
    path('api/payments/submit/', PaymentRequestCreateView.as_view(), name='payment_submit'),
    path('api/payments/status/', MyPaymentStatusView.as_view(), name='payment_status'),
    path('api/payments/redeem-coupon/', RedeemCouponView.as_view(), name='redeem_coupon'),
    
    # Safety
    path('api/report/', ReportCreateView.as_view(), name='report_create'),
    path('api/block/', BlockCreateView.as_view(), name='block_create'),

    # Router based (Photos, Chat)
    path('api/chats/', ChatListView.as_view(), name='chat_list'),
    path('api/chat/typing/', TypingView.as_view(), name='chat_typing'),
    path('api/', include(router.urls)),
    
    # SEO Files
    path('sitemap.xml', TemplateView.as_view(template_name='sitemap.xml', content_type='text/xml')),
    path('robots.txt', TemplateView.as_view(template_name='robots.txt', content_type='text/plain')),
    
    path('', TemplateView.as_view(template_name='index.html')),
]

import os
from pathlib import Path
from django.http import Http404, HttpResponse
from django.views.static import serve
from django.urls import re_path


def serve_media(request, path):
    """Serve media from MEDIA_ROOT, restoring demo assets or DB-backed StoredMedia when missing on disk."""
    clean_path = os.path.normpath(path).replace('\\', '/').lstrip('/')
    try:
        return serve(request, path, document_root=settings.MEDIA_ROOT)
    except Http404:
        try:
            from profiles.demo_users import ensure_demo_photo_files
            ensure_demo_photo_files()
            media_root = Path(settings.MEDIA_ROOT).resolve()
            candidate = (media_root / clean_path).resolve()
            if (media_root in candidate.parents or candidate == media_root) and candidate.is_file():
                return serve(request, path, document_root=settings.MEDIA_ROOT)
        except Exception:
            pass

        try:
            from profiles.models import StoredMedia
            media_obj = StoredMedia.objects.filter(path=clean_path).first()
            if media_obj:
                data = bytes(media_obj.data)
                media_root = Path(settings.MEDIA_ROOT).resolve()
                dest = (media_root / clean_path).resolve()
                if media_root in dest.parents or dest == media_root:
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    with open(dest, 'wb') as fh:
                        fh.write(data)
                resp = HttpResponse(data, content_type=media_obj.content_type or 'application/octet-stream')
                resp['Content-Disposition'] = f'inline; filename="{os.path.basename(clean_path)}"'
                return resp
        except Exception:
            pass

        raise


# Serve media files in development AND production (with DB/demo fallback for ephemeral containers)
urlpatterns += [
    re_path(r'^media/(?P<path>.*)$', serve_media),
]

if settings.DEBUG:
    # Static is handled by WhiteNoise in production, but we keep this for dev
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

# SPA Catch-all Route: Serves index.html for all client-side and programmatic SEO routes
urlpatterns += [
    re_path(r'^(?!api/|admin/|media/|static/|sitemap\.xml|robots\.txt).*$', TemplateView.as_view(template_name='index.html')),
]

