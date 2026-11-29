
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
import json

User = get_user_model()

class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.user = await self.get_user_from_token()
        
        if self.user is None:
            await self.close()
            return

        self.user_group_name = f"user_{self.user.id}"

        # Join room group
        await self.channel_layer.group_add(
            self.user_group_name,
            self.channel_name
        )

        # Join public chat group
        await self.channel_layer.group_add(
            "public_chat",
            self.channel_name
        )

        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'user_group_name'):
            await self.channel_layer.group_discard(
                self.user_group_name,
                self.channel_name
            )
            await self.channel_layer.group_discard(
                "public_chat",
                self.channel_name
            )

    async def public_chat_message(self, event):
        message = event['message']
        await self.send(text_data=json.dumps({
            'type': 'public_message',
            'message': message
        }))

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
            msg_type = data.get('type')

            if msg_type == 'typing':
                receiver_id = data.get('receiver_id')
                if receiver_id:
                    # Forward typing signal to recipient
                    await self.channel_layer.group_send(
                        f"user_{receiver_id}",
                        {
                            'type': 'typing_signal',
                            'sender_id': self.user.id
                        }
                    )
        except Exception as e:
            pass

    async def chat_message(self, event):
        message = event['message']
        await self.send(text_data=json.dumps({
            'message': message
        }))

    async def typing_signal(self, event):
        await self.send(text_data=json.dumps({
            'type': 'typing',
            'sender_id': event['sender_id']
        }))

    async def match_notification(self, event):
        await self.send(text_data=json.dumps({
            'type': 'match_notification',
            'partner_id': event['partner_id'],
            'partner_name': event['partner_name'],
            'partner_photo': event.get('partner_photo'),
            'is_initiator': event.get('is_initiator', False)
        }))

    async def system_notification(self, event):
        await self.send(text_data=json.dumps({
            'type': 'system_notification',
            'title': event.get('title'),
            'body': event.get('body'),
            'notification_type': event.get('notification_type', 'system'),
        }))

    @database_sync_to_async
    def get_user_from_token(self):
        try:
            from urllib.parse import parse_qs
            query_string = self.scope.get('query_string', b'').decode()
            params = parse_qs(query_string)
            token_list = params.get('token')
            if not token_list:
                return None

            access_token = AccessToken(token_list[0])
            user_id = access_token.payload['user_id']
            user = User.objects.get(id=user_id)
            if not user.is_active or user.status in ('perm_banned', 'temp_banned'):
                return None
            return user
        except Exception:
            return None
