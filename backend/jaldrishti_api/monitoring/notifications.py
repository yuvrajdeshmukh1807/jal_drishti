"""Notification channels.

One interface, three channels. In-app is live: the alert is stored and shown.
Email and SMS need a provider account that has not been set up, so their
adapters report that they are not connected and record "not sent". Nothing
here ever claims a message was sent when it was not.

To connect a channel: implement `send` against the provider and return
`connected=True` from `status`. Nothing else changes.
"""

from __future__ import annotations

from dataclasses import dataclass

from jaldrishti_api.models import FarmerProfile


@dataclass(frozen=True)
class Channel:
    id: str
    label: str
    description: str
    connected: bool
    #: Shown to the user when the channel is not connected.
    reason: str | None = None

    def wanted(self, profile: FarmerProfile | None) -> bool:
        if self.id == "in_app":
            return True
        if profile is None:
            return False
        if self.id == "email":
            return bool(profile.notify_email_enabled and profile.notify_email)
        return bool(profile.notify_sms_enabled and profile.notify_sms_phone)

    def send(self) -> dict:
        if self.connected:
            return {"channel": self.id, "status": "delivered"}
        return {"channel": self.id, "status": "not_sent", "reason": self.reason}


CHANNELS = (
    Channel("in_app", "In the app", "Alerts appear in the alert centre and on the bell at the top of the screen.", True),
    Channel(
        "email",
        "Email",
        "A message to your email address when a new alert is raised.",
        False,
        "Email sending is not connected yet.",
    ),
    Channel(
        "sms",
        "SMS",
        "A text message to your phone when a new alert is raised.",
        False,
        "SMS sending is not connected yet.",
    ),
)


def dispatch(profile: FarmerProfile | None) -> list[dict]:
    """Try every channel the user wants, and record what happened on each."""
    return [channel.send() for channel in CHANNELS if channel.wanted(profile)]


def channel_status(profile: FarmerProfile | None) -> list[dict]:
    return [
        {
            "id": channel.id,
            "label": channel.label,
            "description": channel.description,
            "connected": channel.connected,
            "reason": channel.reason,
            "wanted": channel.wanted(profile),
        }
        for channel in CHANNELS
    ]
