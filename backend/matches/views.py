
from rest_framework import views, response, status, permissions, generics
from .models import Swipe, Match
from profiles.models import Profile, StoredMedia
from profiles.permissions import IsProfileComplete
from profiles.demo_users import ensure_demo_users, ensure_demo_photo_files, is_demo_user, DEMO_EMAIL_SET
from reports.models import Block
from django.conf import settings
from django.db.models import Q
from users.models import User
import os
import random


def _filter_available_photo_urls(candidates):
    """Build a map of photo URL -> availability (on disk or backed up in StoredMedia)."""
    media_root = str(getattr(settings, 'MEDIA_ROOT', '') or '')
    missing_from_disk = set()
    for c in candidates:
        for p in c.photos.all():
            name = getattr(p.image, 'name', '')
            if name and not os.path.isfile(os.path.join(media_root, name)):
                missing_from_disk.add(name.lstrip('/'))

    stored_paths = set()
    if missing_from_disk:
        stored_paths = set(
            StoredMedia.objects.filter(path__in=missing_from_disk).values_list('path', flat=True)
        )
    return media_root, stored_paths


def _photo_is_available(photo, media_root, stored_paths):
    name = getattr(photo.image, 'name', '')
    if not name:
        return False
    if os.path.isfile(os.path.join(media_root, name)):
        return True
    return name.lstrip('/') in stored_paths


def _reset_and_check_swipe_limit(user, source='discovery'):
    """Update user activity, reset daily counter if stale, and return (limit, limit_reached)."""
    from django.utils import timezone
    User.objects.filter(pk=user.pk).update(last_activity=timezone.now())
    today = timezone.localdate()
    feed = 'explore' if source == 'explore' else 'discovery'

    if feed == 'explore':
        if not user.last_explore_swipe_date or user.last_explore_swipe_date < today:
            user.explore_swipes_today = 0
            user.last_explore_swipe_date = today
            user.save(update_fields=['explore_swipes_today', 'last_explore_swipe_date'])
        limit = user.effective_explore_daily_swipe_limit
        limit_reached = False if limit >= 100000 else (user.explore_swipes_today >= limit)
        return limit, limit_reached

    if not user.last_swipe_date or user.last_swipe_date < today:
        user.swipes_today = 0
        user.last_swipe_date = today
        user.save(update_fields=['swipes_today', 'last_swipe_date'])
    limit = user.effective_daily_swipe_limit
    limit_reached = False if limit >= 100000 else (user.swipes_today >= limit)
    return limit, limit_reached


def _get_base_candidates(user):
    """Return active users not yet matched, swiped, or blocked by/from the caller."""
    matches = Match.objects.filter(users=user)
    matched_ids = set()
    for m in matches:
        for u in m.users.all():
            if u.id != user.id:
                matched_ids.add(u.id)

    swiped_ids = set(Swipe.objects.filter(swiper=user).values_list('target_id', flat=True))
    blocked_ids = set(Block.objects.filter(blocker=user).values_list('blocked_user_id', flat=True))
    blocked_by_ids = set(Block.objects.filter(blocked_user=user).values_list('blocker_id', flat=True))

    return (
        User.objects.exclude(id=user.id)
        .exclude(id__in=swiped_ids)
        .exclude(id__in=matched_ids)
        .exclude(id__in=blocked_ids)
        .exclude(id__in=blocked_by_ids)
        .filter(status='active')
        .select_related('profile')
        .prefetch_related('photos', 'profile__interests')
    )


def _build_card_dict(c, profile, my_intents, my_interests, media_root, stored_paths):
    if not hasattr(c, 'profile'):
        return None
    score = 0
    c_profile = c.profile

    c_intents = set(c_profile.relationship_intents)
    if my_intents.intersection(c_intents):
        score += 10

    c_interests = set(i.id for i in c_profile.interests.all())
    score += len(my_interests.intersection(c_interests)) * 2

    if c_profile.district == profile.district:
        score += 5

    ordered_photos = sorted(c.photos.all(), key=lambda p: (not p.is_primary, p.id))
    available_photos = [
        p.image.url for p in ordered_photos
        if _photo_is_available(p, media_root, stored_paths)
    ]
    return {
        "user_id": c.id,
        "first_name": c_profile.first_name,
        "age": c_profile.age,
        "district": c_profile.district,
        "bio": c_profile.bio,
        "is_verified": c_profile.is_verified,
        "instagram_handle": getattr(c_profile, 'instagram_handle', ''),
        "photos": available_photos,
        "score": score,
        "_is_demo": c.email in DEMO_EMAIL_SET,
    }


class DiscoveryView(views.APIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def get(self, request):
        user = request.user
        profile, created = Profile.objects.get_or_create(user=user)
        ensure_demo_users()

        limit, limit_reached = _reset_and_check_swipe_limit(user, source='discovery')
        if limit_reached:
            resp = response.Response([], status=status.HTTP_200_OK)
            resp['X-Swipe-Limit-Reached'] = 'true'
            resp['X-Swipe-Limit'] = str(limit)
            return resp

        base_candidates = _get_base_candidates(user)
        candidates = base_candidates

        # Filter by gender interest (My preference)
        if profile.interested_in == 'male':
            candidates = candidates.filter(profile__gender='male')
        elif profile.interested_in == 'female':
            candidates = candidates.filter(profile__gender='female')

        # Reciprocal Filter: Ensure THEY are interested in ME
        if profile.gender:
            candidates = candidates.filter(
                Q(profile__interested_in=profile.gender) |
                Q(profile__interested_in='all')
            )

        # Basic Age Filter (e.g. +/- 10 years preference implicit)
        if profile.age:
            min_age = max(18, profile.age - 10)
            max_age = profile.age + 10
            candidates = candidates.filter(profile__age__gte=min_age, profile__age__lte=max_age)

        my_intents = set(profile.relationship_intents)
        my_interests = set(profile.interests.values_list('id', flat=True))

        strict_list = list(candidates)
        media_root, stored_paths = _filter_available_photo_urls(strict_list)
        scored_results = []
        for c in strict_list:
            res = _build_card_dict(c, profile, my_intents, my_interests, media_root, stored_paths)
            if res:
                scored_results.append(res)

        # Fallback: when user has no matching profiles (or only photoless ones), show available demo users
        if not scored_results or not any(r['photos'] for r in scored_results):
            seen_ids = {r['user_id'] for r in scored_results}
            fallback_list = list(base_candidates.filter(email__in=DEMO_EMAIL_SET).exclude(id__in=seen_ids))
            fb_media_root, fb_stored_paths = _filter_available_photo_urls(fallback_list)
            for c in fallback_list:
                res = _build_card_dict(c, profile, my_intents, my_interests, fb_media_root, fb_stored_paths)
                if res:
                    scored_results.append(res)

        # Always show users with working photos first, then real users before demo fallback, then compatibility score
        scored_results.sort(
            key=lambda x: (1 if x['photos'] else 0, 1 if not x['_is_demo'] else 0, x['score']),
            reverse=True
        )
        for item in scored_results:
            item.pop('_is_demo', None)

        resp = response.Response(scored_results[:50], status=status.HTTP_200_OK)
        resp['X-Swipe-Limit-Reached'] = 'false'
        resp['X-Swipe-Limit'] = str(limit)
        return resp


class ExploreUsersView(views.APIView):
    """Randomized all-profiles swipe feed with subscription-gated Female/Male gender filtering."""
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def get(self, request):
        user = request.user
        profile, _ = Profile.objects.get_or_create(user=user)
        gender_filter = (request.query_params.get('gender') or 'all').strip().lower()

        if gender_filter not in ('all', 'female', 'male'):
            return response.Response({"error": "Invalid gender filter."}, status=status.HTTP_400_BAD_REQUEST)

        if gender_filter in ('female', 'male') and not user.has_active_premium:
            return response.Response(
                {
                    "error": "Upgrade to Premium to filter by Female or Male profiles.",
                    "requires_subscription": True,
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        ensure_demo_users()

        limit, limit_reached = _reset_and_check_swipe_limit(user, source='explore')
        if limit_reached:
            resp = response.Response([], status=status.HTTP_200_OK)
            resp['X-Swipe-Limit-Reached'] = 'true'
            resp['X-Swipe-Limit'] = str(limit)
            return resp

        candidates = _get_base_candidates(user)
        if gender_filter in ('female', 'male'):
            candidates = candidates.filter(profile__gender=gender_filter)

        my_intents = set(profile.relationship_intents)
        my_interests = set(profile.interests.values_list('id', flat=True))

        candidate_list = list(candidates)
        media_root, stored_paths = _filter_available_photo_urls(candidate_list)
        cards = []
        for c in candidate_list:
            card = _build_card_dict(c, profile, my_intents, my_interests, media_root, stored_paths)
            if not card:
                continue
            # Skip completely empty signups with neither a display name nor a photo
            if not card['first_name'] and not card['photos']:
                continue
            card.pop('_is_demo', None)
            cards.append(card)

        # Randomize card order, then stably keep photo-backed cards first
        random.shuffle(cards)
        cards.sort(key=lambda x: 1 if x['photos'] else 0, reverse=True)

        resp = response.Response(cards[:50], status=status.HTTP_200_OK)
        resp['X-Swipe-Limit-Reached'] = 'false'
        resp['X-Swipe-Limit'] = str(limit)
        return resp

class MatchListView(generics.ListAPIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)
    
    def get(self, request):
        ensure_demo_photo_files()
        user = request.user
        matches = Match.objects.filter(users=user)
        
        blocked_ids = set(Block.objects.filter(blocker=user).values_list('blocked_user_id', flat=True))
        blocked_by_ids = set(Block.objects.filter(blocked_user=user).values_list('blocker_id', flat=True))
        
        results = []
        for m in matches:
            other_user = m.users.exclude(id=user.id).first()
            if not other_user: continue
            if other_user.id in blocked_ids or other_user.id in blocked_by_ids: continue
            
            profile = getattr(other_user, 'profile', None)
            photo = other_user.photos.filter(is_primary=True).first() or other_user.photos.first()
            
            results.append({
                "id": m.id,
                "user_id": other_user.id,
                "name": profile.first_name if profile else "User",
                "photo": photo.image.url if photo else None,
                "last_message": "No messages yet"
            })
            
        return response.Response(results)

class SentLikesView(generics.ListAPIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def get(self, request):
        ensure_demo_photo_files()
        user = request.user
        
        # 1. Get everyone I liked
        my_likes = Swipe.objects.filter(swiper=user, action='like')
        liked_user_ids = my_likes.values_list('target_id', flat=True)

        # 2. Get everyone I matched with (so we can exclude them)
        matches = Match.objects.filter(users=user)
        matched_user_ids = set()
        for m in matches:
             for u in m.users.all():
                 if u.id != user.id: matched_user_ids.add(u.id)

        # 3. Filter Blocked
        blocked_ids = set(Block.objects.filter(blocker=user).values_list('blocked_user_id', flat=True))
        blocked_by_ids = set(Block.objects.filter(blocked_user=user).values_list('blocker_id', flat=True))
        
        # 4. Final List (Liked - Matched - Blocked)
        # We fetch the actual User objects now
        final_ids = set(liked_user_ids) - matched_user_ids - blocked_ids - blocked_by_ids
        
        target_users = User.objects.filter(id__in=final_ids, status='active').select_related('profile').prefetch_related('photos')
        
        results = []
        for target in target_users:
            profile = getattr(target, 'profile', None)
            photo = target.photos.filter(is_primary=True).first() or target.photos.first()
            
            results.append({
                "user_id": target.id,
                "name": profile.first_name if profile else "User",
                "age": profile.age if profile else None,
                "photo": photo.image.url if photo else None,
            })
            
        return response.Response(results)

class ReceivedLikesView(generics.ListAPIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def get(self, request):
        ensure_demo_photo_files()
        user = request.user
        
        they_liked_me = Swipe.objects.filter(target=user, action='like')
        liker_ids = they_liked_me.values_list('swiper_id', flat=True)

        matches = Match.objects.filter(users=user)
        matched_user_ids = set()
        for m in matches:
             for u in m.users.all():
                 if u.id != user.id: matched_user_ids.add(u.id)

        blocked_ids = set(Block.objects.filter(blocker=user).values_list('blocked_user_id', flat=True))
        blocked_by_ids = set(Block.objects.filter(blocked_user=user).values_list('blocker_id', flat=True))
        
        final_ids = set(liker_ids) - matched_user_ids - blocked_ids - blocked_by_ids
        
        likers = User.objects.filter(id__in=final_ids, status='active').select_related('profile').prefetch_related('photos')
        
        results = []
        for target in likers:
            profile = getattr(target, 'profile', None)
            photo = target.photos.filter(is_primary=True).first() or target.photos.first()
            
            results.append({
                "user_id": target.id,
                "name": profile.first_name if profile else "User",
                "age": profile.age if profile else None,
                "photo": photo.image.url if photo else None,
            })
            
        return response.Response({
            "is_premium": user.has_active_premium,
            "likes": results
        })

class SwipeView(views.APIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def post(self, request):
        target_id = request.data.get('target_id')
        action = request.data.get('action') # 'like' or 'dislike'
        
        if not target_id or action not in ['like', 'dislike']:
            return response.Response({"error": "Invalid data"}, status=status.HTTP_400_BAD_REQUEST)
        
        user = request.user
        try:
            target_id_int = int(target_id)
        except (TypeError, ValueError):
            return response.Response({"error": "Invalid target user"}, status=status.HTTP_400_BAD_REQUEST)

        if target_id_int == user.id:
            return response.Response({"error": "Cannot swipe on yourself"}, status=status.HTTP_400_BAD_REQUEST)

        target_user = User.objects.filter(id=target_id_int, status='active').first()
        if not target_user:
            return response.Response({"error": "User not found"}, status=status.HTTP_404_NOT_FOUND)

        is_blocked = Block.objects.filter(
            Q(blocker=user, blocked_user=target_user) |
            Q(blocker=target_user, blocked_user=user)
        ).exists()
        if is_blocked:
            return response.Response({"error": "Cannot swipe on blocked user"}, status=status.HTTP_403_FORBIDDEN)
        
        source = (request.data.get('source') or 'discovery').strip().lower()
        if source not in ('discovery', 'explore'):
            source = 'discovery'

        # Check swipe limits (Discovery: 6, Explore: 22 on free tier)
        ensure_demo_photo_files()
        limit, limit_reached = _reset_and_check_swipe_limit(user, source=source)

        existing_swipe = Swipe.objects.filter(swiper=user, target=target_user).first()
        if not existing_swipe:
            if limit_reached:
                msg = (
                    "Explore daily swipe limit reached. Upgrade for more."
                    if source == 'explore'
                    else "Daily swipe limit reached. Upgrade for more."
                )
                return response.Response({"error": msg, "daily_limit": limit}, status=status.HTTP_403_FORBIDDEN)

        swipe, created = Swipe.objects.update_or_create(
            swiper=user, target=target_user,
            defaults={'action': action, 'source': source} if not existing_swipe else {'action': action}
        )

        if created:
            if source == 'explore':
                user.explore_swipes_today += 1
                user.save(update_fields=['explore_swipes_today'])
            else:
                user.swipes_today += 1
                user.save(update_fields=['swipes_today'])

        # Check for Match
        is_match = False
        match_details = None
        
        if action == 'like':
            if is_demo_user(target_user):
                Swipe.objects.update_or_create(
                    swiper=target_user, target=user,
                    defaults={'action': 'like'}
                )
            reverse_swipe = Swipe.objects.filter(swiper=target_user, target=user, action='like').exists()
            if reverse_swipe:
                already_matched = Match.objects.filter(users=user).filter(users=target_user).exists()
                is_match = True
                target_photo = target_user.photos.filter(is_primary=True).first() or target_user.photos.first()
                match_details = {
                    "user_id": target_user.id,
                    "name": target_user.display_name,
                    "photo": target_photo.image.url if target_photo else None
                }

                if not already_matched:
                    match = Match.objects.create()
                    match.users.add(user, target_user)

                    # Create Persistent Notifications
                    from users.models import Notification
                    Notification.objects.create(
                        user=user,
                        title="It's a Match! 💖",
                        body=f"You matched with {target_user.display_name}!",
                        type="match",
                        related_id=target_user.id
                    )
                    Notification.objects.create(
                        user=target_user,
                        title="It's a Match! 💖",
                        body=f"You matched with {user.display_name}!",
                        type="match",
                        related_id=user.id
                    )

                    # Notify both users over Channels safely
                    try:
                        from channels.layers import get_channel_layer
                        from asgiref.sync import async_to_sync
                        channel_layer = get_channel_layer()
                        if channel_layer:
                            async_to_sync(channel_layer.group_send)(
                                f"user_{user.id}",
                                {
                                    "type": "match_notification",
                                    "partner_id": target_user.id,
                                    "partner_name": target_user.display_name,
                                    "partner_photo": target_photo.image.url if target_photo else None,
                                    "is_initiator": True
                                }
                            )
                            my_photo = user.photos.filter(is_primary=True).first() or user.photos.first()
                            async_to_sync(channel_layer.group_send)(
                                f"user_{target_user.id}",
                                {
                                    "type": "match_notification",
                                    "partner_id": user.id,
                                    "partner_name": user.display_name,
                                    "partner_photo": my_photo.image.url if my_photo else None,
                                    "is_initiator": False
                                }
                            )
                    except Exception as e:
                        print(f"Match WS notify error: {e}")
        
        used_today = user.explore_swipes_today if source == 'explore' else user.swipes_today
        is_limit_reached = False if limit >= 100000 else (used_today >= limit)

        return response.Response({
            "status": "success",
            "is_match": is_match,
            "match_details": match_details,
            "source": source,
            "daily_limit": limit,
            "limit_reached": is_limit_reached,
        })

class UndoSwipeView(views.APIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def post(self, request):
        user = request.user
        source = (request.data.get('source') or '').strip().lower()
        if source not in ('discovery', 'explore'):
            source = ''
        from django.utils import timezone
        
        # Reset back swipe counter if new day
        today = timezone.localdate()
        if user.last_back_swipe_date < today:
            user.back_swipes_today = 0
            user.last_back_swipe_date = today
            user.save()
            
        if user.has_active_premium:
            limit = 1000000 if (user.tier or '').lower() == 'platinum' else 60
        else:
            limit = 6
        
        if user.back_swipes_today >= limit:
            return response.Response({"error": "Daily back swipe limit reached."}, status=status.HTTP_403_FORBIDDEN)
            
        # Get last swipe (optionally scoped to the active feed)
        swipe_qs = Swipe.objects.filter(swiper=user)
        if source:
            swipe_qs = swipe_qs.filter(source=source)
        last_swipe = swipe_qs.order_by('-timestamp').first()
        if not last_swipe:
            return response.Response({"error": "No swipes to undo"}, status=status.HTTP_400_BAD_REQUEST)
            
        # Handle Match Reversal
        if last_swipe.action == 'like':
            matches = Match.objects.filter(users=user).filter(users=last_swipe.target)
            if matches.exists():
                matches.delete()
                from users.models import Notification
                Notification.objects.filter(type='match', user=user, related_id=last_swipe.target_id).delete()
                Notification.objects.filter(type='match', user=last_swipe.target, related_id=user.id).delete()
            if is_demo_user(last_swipe.target):
                Swipe.objects.filter(swiper=last_swipe.target, target=user).delete()
        
        undo_source = last_swipe.source
        last_swipe.delete()
        
        # Update counters for the feed where that swipe was performed
        if undo_source == 'explore':
            if not user.last_explore_swipe_date or user.last_explore_swipe_date < today:
                user.explore_swipes_today = 0
                user.last_explore_swipe_date = today
            elif user.explore_swipes_today > 0:
                user.explore_swipes_today -= 1
        else:
            if not user.last_swipe_date or user.last_swipe_date < today:
                user.swipes_today = 0
                user.last_swipe_date = today
            elif user.swipes_today > 0:
                user.swipes_today -= 1
            
        user.back_swipes_today += 1
        user.save()
        
        return response.Response({"status": "undone", "remaining_back_swipes": limit - user.back_swipes_today})
