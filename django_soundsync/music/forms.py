"""Validation forms for SoundSync authentication."""

import re

from django import forms
from django.contrib.auth import get_user_model

User = get_user_model()
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class RegisterForm(forms.Form):
    username = forms.CharField(min_length=2, max_length=40, strip=True)
    email = forms.EmailField(max_length=254)
    password = forms.CharField(min_length=8, max_length=128, widget=forms.PasswordInput)
    confirm_password = forms.CharField(min_length=8, max_length=128, widget=forms.PasswordInput)

    def clean_email(self) -> str:
        email = self.cleaned_data["email"].strip().lower()
        if not EMAIL_RE.match(email):
            raise forms.ValidationError("Enter a valid email address.")
        if User.objects.filter(email__iexact=email).exists():
            raise forms.ValidationError("An account with this email already exists.")
        return email

    def clean_username(self) -> str:
        username = self.cleaned_data["username"].strip()
        if len(username) < 2:
            raise forms.ValidationError("Username must be at least 2 characters.")
        if User.objects.filter(username__iexact=username).exists():
            raise forms.ValidationError("This username is already taken.")
        return username

    def clean(self):
        cleaned = super().clean()
        password = cleaned.get("password")
        confirm = cleaned.get("confirm_password")
        if password and confirm and password != confirm:
            self.add_error("confirm_password", "Passwords do not match.")
        return cleaned


class LoginForm(forms.Form):
    email = forms.EmailField(max_length=254)
    password = forms.CharField(max_length=128, widget=forms.PasswordInput)

    def clean_email(self) -> str:
        return self.cleaned_data["email"].strip().lower()
