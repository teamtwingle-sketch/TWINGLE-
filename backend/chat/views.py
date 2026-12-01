
from rest_framework import viewsets, permissions, response, status, serializers, generics, views
from .models import ChatMessage
from matches.models import Match
from reports.models import Block
from profiles.permissions import IsProfileComplete
from django.db.models import Q
from users.models import User
from django.utils import timezone
import datetime
import re
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
from .models import ChatMessage, PublicMessage
# Simple in-memory typing status for MVP
TYPING_STORE = {}

class MessageSerializer(serializers.ModelSerializer):
    reply_to = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
        fields = '__all__'
        read_only_fields = ('sender', 'timestamp')

    def get_reply_to(self, obj):
        if obj.parent_message:
            return {
                "id": obj.parent_message.id, 
                "content": obj.parent_message.content,
                "sender": obj.parent_message.sender.display_name
            }
        return None

class ChatViewSet(viewsets.ModelViewSet):
    serializer_class = MessageSerializer
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def get_queryset(self):
        other_user_id = self.request.query_params.get('user_id')
        if not other_user_id:
            return ChatMessage.objects.none()
        
        return ChatMessage.objects.filter(
            (Q(sender=self.request.user) & Q(receiver_id=other_user_id)) |
            (Q(sender_id=other_user_id) & Q(receiver=self.request.user))
        ).order_by('timestamp')

    def list(self, request, *args, **kwargs):
        other_user_id = request.query_params.get('user_id')
        if other_user_id:
            try:
                other_uid_int = int(other_user_id)
                is_blocked = Block.objects.filter(
                    Q(blocker=request.user, blocked_user_id=other_uid_int) |
                    Q(blocker_id=other_uid_int, blocked_user=request.user)
                ).exists()
                if is_blocked:
                    return response.Response({
                        "messages": [],
                        "partner_status": {"is_blocked": True}
                    })
            except (TypeError, ValueError):
                return response.Response({"messages": [], "partner_status": {}})

        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        
        # Update My Activity
        User.objects.filter(pk=request.user.pk).update(last_activity=timezone.now())

        # Mark as read
        if self.request.query_params.get('user_id'):
            other_uid = self.request.query_params.get('user_id')
            ChatMessage.objects.filter(
                sender_id=other_uid, 
                receiver=request.user, 
                is_read=False
            ).update(is_read=True)

        # Metadata about partner
        other_user_id = request.query_params.get('user_id')
        partner_data = {}
        if other_user_id:
            try:
                other_user = User.objects.get(pk=other_user_id)
                # Online if active in last 2 mins
                is_online = False
                if other_user.last_activity:
                    diff = timezone.now() - other_user.last_activity
                    is_online = diff.total_seconds() < 120
                
                # Check typing
                is_typing = False
                typing_key = f"{other_user_id}:{request.user.id}"
                last_typed = TYPING_STORE.get(typing_key)
                if last_typed:
                    if (datetime.datetime.now() - last_typed).total_seconds() < 3:
                        is_typing = True

                partner_data = {
                    "is_online": is_online,
                    "last_seen": other_user.last_activity,
                    "is_typing": is_typing
                }
            except User.DoesNotExist:
                pass

        return response.Response({
            "messages": serializer.data,
            "partner_status": partner_data
        })

    def create(self, request, *args, **kwargs):
        receiver_id = request.data.get('receiver')
        try:
            receiver_id_int = int(receiver_id)
        except (TypeError, ValueError):
            return response.Response({"error": "Invalid recipient."}, status=status.HTTP_400_BAD_REQUEST)

        if receiver_id_int == request.user.id:
            return response.Response({"error": "You cannot message yourself."}, status=status.HTTP_400_BAD_REQUEST)

        # Update My Activity
        User.objects.filter(pk=request.user.pk).update(last_activity=timezone.now())
        
        # Check for block
        is_blocked = Block.objects.filter(
            Q(blocker=request.user, blocked_user_id=receiver_id_int) |
            Q(blocker_id=receiver_id_int, blocked_user=request.user)
        ).exists()
        
        if is_blocked:
             return response.Response({"error": "You cannot message this user."}, status=status.HTTP_403_FORBIDDEN)

        # Check if matched before allowing chat
        is_matched = Match.objects.filter(users=request.user).filter(users__id=receiver_id_int).exists()
        if not is_matched:
            return response.Response({"error": "You must match before chatting"}, status=status.HTTP_403_FORBIDDEN)
        
        content = request.data.get('content', '') or ''
        msg_type = request.data.get('message_type', 'text')
        if msg_type == 'text' and not content.strip():
            return response.Response({"error": "Message cannot be empty."}, status=status.HTTP_400_BAD_REQUEST)
        if "http" in content.lower() or "@" in content:
            return response.Response({"error": "External links and emails are not allowed for safety."}, status=status.HTTP_400_BAD_REQUEST)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(sender=request.user)
        return response.Response(serializer.data, status=status.HTTP_201_CREATED)

class TypingView(views.APIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def post(self, request):
        receiver_id = request.data.get('receiver_id')
        if receiver_id:
            key = f"{request.user.id}:{receiver_id}"
            TYPING_STORE[key] = datetime.datetime.now()
        return response.Response({"status": "ok"})

class ChatListView(generics.ListAPIView):
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)
    
    def get(self, request):
        from profiles.demo_users import ensure_demo_photo_files
        ensure_demo_photo_files()
        user = request.user
        messages = ChatMessage.objects.filter(Q(sender=user) | Q(receiver=user)).order_by('-timestamp')
        
        participants = set()
        for m in messages:
            participants.add(m.sender_id if m.sender_id != user.id else m.receiver_id)
        
        blocked_ids = set(Block.objects.filter(blocker=user).values_list('blocked_user_id', flat=True))
        blocked_by_ids = set(Block.objects.filter(blocked_user=user).values_list('blocker_id', flat=True))
            
        results = []
        for p_id in participants:
            if p_id in blocked_ids or p_id in blocked_by_ids: continue

            try:
                other_user = User.objects.get(id=p_id)
                profile = getattr(other_user, 'profile', None)
                photo = other_user.photos.filter(is_primary=True).first() or other_user.photos.first()
                last_msg = messages.filter(Q(sender_id=p_id) | Q(receiver_id=p_id)).first()
                unread_count = ChatMessage.objects.filter(sender_id=p_id, receiver=user, is_read=False).count()

                if last_msg:
                    if last_msg.message_type in ('text', 'call') and last_msg.content:
                        last_msg_text = last_msg.content
                    elif last_msg.message_type == 'call':
                        last_msg_text = "Voice call"
                    else:
                        last_msg_text = "Voice message"
                else:
                    last_msg_text = ""

                results.append({
                    "user_id": other_user.id,
                    "name": other_user.display_name,
                    "photo": photo.image.url if photo and photo.image else None,
                    "last_msg": last_msg_text,
                    "time": last_msg.timestamp if last_msg else None,
                    "unread_count": unread_count
                })
            except User.DoesNotExist:
                continue
        
        # Sort by time descend
        results.sort(key=lambda x: x['time'] if x['time'] else datetime.datetime.min.replace(tzinfo=datetime.timezone.utc), reverse=True)
            
        return response.Response(results)

from .models import Call
from rest_framework.decorators import action

class CallSerializer(serializers.ModelSerializer):
    caller_name = serializers.SerializerMethodField()
    caller_photo = serializers.SerializerMethodField()

    class Meta:
        model = Call
        fields = '__all__'

    def get_caller_name(self, obj):
        return obj.caller.display_name

    def get_caller_photo(self, obj):
        photo = obj.caller.photos.filter(is_primary=True).first() or obj.caller.photos.first()
        return photo.image.url if photo and photo.image else None

class CallViewSet(viewsets.ModelViewSet):
    queryset = Call.objects.all()
    serializer_class = CallSerializer
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    @action(detail=False, methods=['post'])
    def start(self, request):
        receiver_id = request.data.get('receiver')
        sdp_offer = request.data.get('sdp_offer')
        try:
            receiver_id_int = int(receiver_id)
        except (TypeError, ValueError):
            return response.Response({"error": "Invalid receiver."}, status=status.HTTP_400_BAD_REQUEST)

        if receiver_id_int == request.user.id:
            return response.Response({"error": "Cannot call yourself."}, status=status.HTTP_400_BAD_REQUEST)

        if not User.objects.filter(id=receiver_id_int, status='active', is_active=True).exists():
            return response.Response({"error": "Recipient not found."}, status=status.HTTP_404_NOT_FOUND)

        is_blocked = Block.objects.filter(
            Q(blocker=request.user, blocked_user_id=receiver_id_int) |
            Q(blocker_id=receiver_id_int, blocked_user=request.user)
        ).exists()
        if is_blocked:
            return response.Response({"error": "Cannot call this user."}, status=status.HTTP_403_FORBIDDEN)

        User.objects.filter(pk=request.user.pk).update(last_activity=timezone.now())
        
        # Close pending calls
        Call.objects.filter(caller=request.user, status='initiated').update(status='ended')
        
        call = Call.objects.create(
            caller=request.user,
            receiver_id=receiver_id_int,
            sdp_offer=sdp_offer,
            status='initiated'
        )
        
        # Create Chat History Item
        ChatMessage.objects.create(
            sender=request.user,
            receiver_id=receiver_id_int,
            message_type='call',
            content='Call started'
        )
        
        return response.Response(CallSerializer(call).data)
        
    @action(detail=True, methods=['post'])
    def answer(self, request, pk=None):
        call = self.get_object()
        sdp_answer = request.data.get('sdp_answer')
        
        if call.receiver != request.user:
            return response.Response({"error": "Not your call"}, status=403)
            
        call.sdp_answer = sdp_answer
        call.status = 'active'
        call.save()
        return response.Response(CallSerializer(call).data)
        
    @action(detail=True, methods=['post'])
    def end(self, request, pk=None):
        call = self.get_object()
        if call.receiver != request.user and call.caller != request.user:
             return response.Response({"error": "Not your call"}, status=403)
        call.status = 'ended'
        call.save()
        return response.Response({"status": "ended"})

    @action(detail=False, methods=['get'])
    def poll(self, request):
        now = timezone.now()
        call_id_param = request.query_params.get('call_id')

        # Check newest incoming calls (invited)
        incoming = Call.objects.filter(
            receiver=request.user, 
            status='initiated', 
            created_at__gte=now - datetime.timedelta(seconds=45)
        ).order_by('-created_at').first()
        
        # Check updates for MY calls (prefer exact call_id if provided)
        my_call_qs = Call.objects.filter(caller=request.user)
        if call_id_param and str(call_id_param).isdigit():
            my_call = my_call_qs.filter(id=int(call_id_param)).first()
        else:
            my_call = my_call_qs.filter(
                updated_at__gte=now - datetime.timedelta(seconds=10)
            ).order_by('-updated_at').first()

        # Check updates for active/recent incoming calls (where I am receiver) to see if ended
        active_incoming_qs = Call.objects.filter(
            receiver=request.user,
            status__in=['ended', 'rejected']
        )
        if call_id_param and str(call_id_param).isdigit():
            active_incoming = active_incoming_qs.filter(id=int(call_id_param)).first()
        else:
            active_incoming = active_incoming_qs.filter(
                updated_at__gte=now - datetime.timedelta(seconds=10)
            ).order_by('-updated_at').first()
            # Do not let an older ended call override a newer initiated call
            if incoming and active_incoming and active_incoming.updated_at < incoming.created_at:
                active_incoming = None

        data = {}
        if incoming:
            data['incoming'] = CallSerializer(incoming).data
        
        if my_call:
             data['my_call'] = CallSerializer(my_call).data
        if active_incoming:
             data['incoming_update'] = CallSerializer(active_incoming).data
            
        return response.Response(data)

class PublicMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    reply_to = serializers.SerializerMethodField()
    
    class Meta:
        model = PublicMessage
        fields = ['id', 'sender', 'sender_name', 'content', 'timestamp', 'parent_message', 'reply_to']
        read_only_fields = ['sender', 'timestamp', 'reply_to']
        extra_kwargs = {'parent_message': {'write_only': True}}

    def get_sender_name(self, obj):
        return obj.sender.display_name

    def get_reply_to(self, obj):
        if obj.parent_message:
            return {
                "id": obj.parent_message.id,
                "content": obj.parent_message.content,
                "sender_name": obj.parent_message.sender.display_name
            }
        return None

class PublicChatViewSet(viewsets.ModelViewSet):
    queryset = PublicMessage.objects.order_by('-timestamp')[:50] # Last 50 messages
    serializer_class = PublicMessageSerializer
    permission_classes = (permissions.IsAuthenticated, IsProfileComplete)

    def get_queryset(self):
        # Return in timeline order (oldest first) for frontend, but slice from newest
        return PublicMessage.objects.select_related('sender', 'sender__profile').order_by('-timestamp')[:100]

    def list(self, request, *args, **kwargs):
        # Auto-delete messages older than 24 hours
        cutoff = timezone.now() - datetime.timedelta(hours=24)
        PublicMessage.objects.filter(timestamp__lt=cutoff).delete()

        # We want the last 100 messages, but in chronological order
        queryset = PublicMessage.objects.select_related('sender', 'sender__profile').order_by('-timestamp')[:100]
        serializer = self.get_serializer(queryset, many=True)
        # Reverse to show Old -> New
        return response.Response(list(reversed(serializer.data)))

    def create(self, request, *args, **kwargs):
        content = request.data.get('content', '') or ''
        
        # 1. Regex Validation (No URLs, No Phones)
        # Phone: Matches simplified patterns of 10-digit numbers or +91 format
        phone_pattern = r'(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}'
        # URL: Matches http/https/ftp or www links case-insensitively
        url_pattern = r'(https?:\/\/|ftp:\/\/|www\.)[^\s]+'
        
        if re.search(url_pattern, content, re.IGNORECASE):
             return response.Response({"error": "Links are not allowed in public chat."}, status=status.HTTP_400_BAD_REQUEST)
        
        if re.search(phone_pattern, content):
             return response.Response({"error": "Phone numbers are not allowed for safety."}, status=status.HTTP_400_BAD_REQUEST)
             
        # Strict Text Check
        if not content.strip():
             return response.Response({"error": "Empty message"}, status=status.HTTP_400_BAD_REQUEST)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        msg = serializer.save(sender=request.user)
        
        # 2. Broadcast to WebSocket (Safely)
        try:
            channel_layer = get_channel_layer()
            async_to_sync(channel_layer.group_send)(
                "public_chat",
                {
                    "type": "public_chat_message",
                    "message": serializer.data
                }
            )
        except Exception as e:
            print(f"WS Broadcast Error: {e}")
            # Do not fail the request if broadcast fails
        
        return response.Response(serializer.data, status=status.HTTP_201_CREATED)
