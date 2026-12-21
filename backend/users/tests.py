from unittest.mock import patch

from django.urls import reverse
from rest_framework.test import APITestCase

from .models import User


class GoogleLoginTests(APITestCase):
    web = "907842385473-m4o5usepc70enftf6heo2dmuctns2hdd.apps.googleusercontent.com"
    android = "907842385473-f20alj9atrbj1aet5um09geeb8c7sf8p.apps.googleusercontent.com"

    def sign_in(self, email, audience):
        claims = {"email": email, "aud": audience, "given_name": "Google name"}
        with patch("users.views.id_token.verify_oauth2_token", return_value=claims):
            return self.client.post(reverse("auth_google"), {"token": "fixture"}, format="json")

    def test_existing_user_keeps_profile_across_clients(self):
        user = User.objects.create_user(email="returning@example.test")
        profile = user.profile
        profile.first_name = "Existing name"
        profile.save()

        for audience in (self.web, self.android):
            with self.subTest(audience=audience):
                response = self.sign_in(user.email, audience)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data["user_id"], user.pk)
                self.assertTrue(response.data["access"])
                self.assertTrue(response.data["refresh"])
                user.refresh_from_db()
                self.assertEqual(user.profile.pk, profile.pk)
                self.assertEqual(user.profile.first_name, "Existing name")

    def test_first_sign_in_starts_onboarding(self):
        response = self.sign_in("new@example.test", self.web)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["is_profile_complete"])
        self.assertFalse(User.objects.get(pk=response.data["user_id"]).has_usable_password())

    def test_unrecognized_client_is_rejected(self):
        response = self.sign_in("unrecognized@example.test", "different-client")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(email="unrecognized@example.test").exists())
