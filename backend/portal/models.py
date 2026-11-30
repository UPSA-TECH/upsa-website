from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Greatest, Least
from django.utils import timezone

from .storage import avatar_storage, resume_storage

REQUEST_TYPE_CHOICES = [
    ("connect", "Connect"),
    ("referral", "Referral"),
    ("mentorship", "Mentorship"),
]

REQUEST_STATUS_CHOICES = [
    ("pending", "Pending"),
    ("accepted", "Accepted"),
    ("declined", "Declined"),
    ("cancelled", "Cancelled"),
    # Pending for REQUEST_EXPIRY with no answer (portal.views.expire_stale_requests).
    ("expired", "Expired"),
]

CONNECTION_STATUS_CHOICES = [
    ("active", "Active"),
    ("cancelled", "Cancelled"),
]


def avatar_upload_path(instance, filename):
    return f"avatars/{instance.user_id}/{filename}"


class Profile(models.Model):
    """A member's portal profile. One per Django user, created on first
    touch of /api/members/me/ rather than at sign-up time."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    avatar = models.ImageField(upload_to=avatar_upload_path, storage=avatar_storage, blank=True, null=True)
    name = models.CharField(max_length=150, blank=True)
    headline = models.CharField(max_length=200, blank=True)
    university = models.CharField(max_length=200, blank=True)
    major = models.CharField(max_length=200, blank=True)
    company = models.CharField(max_length=200, blank=True)
    role = models.CharField(max_length=200, blank=True)
    industry = models.CharField(max_length=200, blank=True)
    location = models.CharField(max_length=200, blank=True)
    bio = models.TextField(blank=True)
    skills = models.JSONField(default=list, blank=True)
    # The only visibility opt-in left: a verified professional is discoverable
    # by default (see ProfessionalListView), this just controls whether they're
    # open to being asked for a job referral specifically - a bigger ask than a
    # normal "let's connect" request, worth opting into separately.
    referrals_available = models.BooleanField(default=False)
    # Open to anyone, student or professional. Gates the "mentorship" request type.
    mentoring_available = models.BooleanField(default=False)
    # Self-serve: a member sets this themselves once they've filled in
    # company + role (enforced in the serializer), no admin review. There's no
    # real way to verify anyone's claimed employer anyway - LinkedIn has the
    # same gap - so a review step was only ever a speed bump, not a check.
    # REPORTS_TO_FLAG reports instead flags a profile for an admin to look at
    # after the fact (see ProfileReport below).
    is_professional = models.BooleanField(default=False)
    # Status comes from this plus is_professional: student, working, or both.
    currently_studying = models.BooleanField(default=False)
    # Two separate switches because they answer to different people. hidden is
    # the member's own "deactivate my account" from Settings - they can turn it
    # back off any time. deactivated is the admin's suspension and is read-only
    # through the API, otherwise moderating someone would be undone by a PATCH.
    # Either one hides the member and blocks them from reaching out to anyone
    # (see views._ensure_can_interact).
    hidden = models.BooleanField(default=False)
    deactivated = models.BooleanField(default=False)
    email_notifications = models.BooleanField(default=True)
    flagged_for_review = models.BooleanField(default=False)
    # Recomputed on every profile save from name/avatar/bio/location plus
    # either the student or professional field set - this, not is_professional,
    # is what gates Discover visibility. Stored rather than computed per-query
    # since recomputing it needs application logic (is_actually_complete),
    # not just a filter() clause.
    onboarding_complete = models.BooleanField(default=False)
    terms_accepted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["onboarding_complete", "deactivated"])]

    def __str__(self):
        return self.name or f"profile:{self.user_id}"

    @property
    def status(self):
        if self.is_professional:
            return "both" if self.currently_studying else "working"
        # A brand-new profile has neither flag set yet.
        return "student"

    def is_actually_complete(self):
        """Every field required to be listed in Discover: name, photo, bio,
        location, and either the student fields or the professional fields
        filled in (can be both, just not neither). Skills and industry are
        optional - never required to finish onboarding."""
        if not (self.name.strip() and self.avatar and self.bio.strip() and self.location.strip()):
            return False
        is_student_done = bool(self.university.strip() and self.major.strip())
        is_professional_done = bool(self.company.strip() and self.role.strip())
        return is_student_done or is_professional_done

    def refresh_onboarding_complete(self):
        """Call after changing any field that feeds is_actually_complete();
        does not save - callers already have their own save() to batch into."""
        self.onboarding_complete = self.is_actually_complete()


class Education(models.Model):
    """One school entry on a profile - a member can have several."""

    profile = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name="education")
    school = models.CharField(max_length=200)
    degree = models.CharField(max_length=200, blank=True)
    field_of_study = models.CharField(max_length=200, blank=True)
    start_year = models.PositiveIntegerField(null=True, blank=True)
    end_year = models.PositiveIntegerField(null=True, blank=True)
    currently_studying = models.BooleanField(default=False)

    class Meta:
        ordering = ["-start_year", "-id"]

    def __str__(self):
        return f"{self.school} ({self.profile_id})"


class WorkExperience(models.Model):
    """One job entry on a profile - a member can have several."""

    profile = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name="experience")
    job_title = models.CharField(max_length=200)
    company = models.CharField(max_length=200)
    employment_type = models.CharField(max_length=100, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    currently_working = models.BooleanField(default=False)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["-start_date", "-id"]

    def __str__(self):
        return f"{self.job_title} @ {self.company} ({self.profile_id})"


class Certification(models.Model):
    """One license/certification entry on a profile - a member can have several."""

    profile = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name="certifications")
    name = models.CharField(max_length=200)
    issuing_organization = models.CharField(max_length=200, blank=True)
    issue_date = models.DateField(null=True, blank=True)
    expiration_date = models.DateField(null=True, blank=True)
    credential_url = models.URLField(max_length=500, blank=True)

    class Meta:
        ordering = ["-issue_date", "-id"]

    def __str__(self):
        return f"{self.name} ({self.profile_id})"


# How many distinct members reporting the same profile flags it for an admin.
REPORTS_TO_FLAG = 3


class ProfileReport(models.Model):
    """A member flagging another member's profile as fake/suspicious.

    Reactive moderation, not pre-approval: anyone can list themselves as a
    professional the moment they fill in company + role, and this is the
    backstop if that gets abused - once REPORTS_TO_FLAG distinct people report
    the same profile, it's flagged for an admin to look at (see admin.py).
    """

    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports_filed")
    reported = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports_received")
    reason = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["reporter", "reported"], name="one_report_per_reporter_per_profile"),
        ]

    def __str__(self):
        return f"{self.reporter_id} reported {self.reported_id}"


class Block(models.Model):
    """`blocker` never wants to hear from `blocked` again. Takes effect in
    both directions (neither can see the other's profile, request, or
    message - see views.blocked_between) and needs no staff involvement.
    Reversible: the blocker deletes the row from Settings."""

    blocker = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="blocks_made")
    blocked = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="blocks_received")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["blocker", "blocked"], name="one_block_per_pair"),
            models.CheckConstraint(condition=~Q(blocker=models.F("blocked")), name="cannot_block_yourself"),
        ]

    def __str__(self):
        return f"{self.blocker_id} blocked {self.blocked_id}"


class AdminLoginFailure(models.Model):
    """One failed sign-in to the Django admin. Counted by
    portal/admin_security.py to lock out password guessing. Kept in the
    database rather than the cache so the count is shared by every worker
    process even without Redis. Old rows are pruned automatically."""

    username = models.CharField(max_length=150, db_index=True)
    ip_address = models.CharField(max_length=64, db_index=True)
    failed_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-failed_at"]

    def __str__(self):
        return f"{self.username or '?'} from {self.ip_address} at {self.failed_at:%Y-%m-%d %H:%M}"


class BugReport(models.Model):
    """A free-text bug report from the little side-tab form in the portal.
    Read in the admin, not acted on automatically - no status/severity
    workflow, this is meant to be low-friction for whoever's testing."""

    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="bug_reports")
    description = models.TextField(max_length=2000)
    page_url = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.reporter_id}: {self.description[:50]}"


class ConnectionRequest(models.Model):
    from_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sent_requests")
    to_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="received_requests")
    request_type = models.CharField(max_length=20, choices=REQUEST_TYPE_CHOICES)
    message = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=REQUEST_STATUS_CHOICES, default="pending")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["to_user", "status"]),
            models.Index(fields=["from_user", "status"]),
            # The sync check's "newest change" lookups read one entry from these.
            models.Index(fields=["from_user", "updated_at"]),
            models.Index(fields=["to_user", "updated_at"]),
        ]

    def __str__(self):
        return f"{self.from_user_id} -> {self.to_user_id} ({self.request_type}, {self.status})"


class Connection(models.Model):
    request = models.OneToOneField(ConnectionRequest, on_delete=models.CASCADE, related_name="connection")
    member_a = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="connections_as_a")
    member_b = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="connections_as_b")
    status = models.CharField(max_length=20, choices=CONNECTION_STATUS_CHOICES, default="active")
    since = models.DateTimeField(auto_now_add=True)
    # Bumped on any change, including a new message. The portal asks "has
    # anything changed?" with a single cheap query on this instead of
    # re-downloading everything.
    updated_at = models.DateTimeField(auto_now=True)
    # The latest message, kept here so listing connections shows a preview
    # without a query per connection.
    last_message_at = models.DateTimeField(null=True, blank=True)
    last_message_text = models.CharField(max_length=140, blank=True)
    last_message_sender_id = models.IntegerField(null=True, blank=True)
    # When each member last had this conversation open, so "unread" survives a
    # reload and is shared across their tabs and devices. One column per
    # member rather than a separate table: a connection only ever has two,
    # and it keeps the connections list a single query.
    member_a_last_read_at = models.DateTimeField(null=True, blank=True)
    member_b_last_read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-since"]
        # The sync check's "newest change" lookups read one entry from these.
        indexes = [
            models.Index(fields=["member_a", "updated_at"]),
            models.Index(fields=["member_b", "updated_at"]),
        ]
        constraints = [
            # At most one live connection per pair of people, whichever of
            # them sent the request (hence LEAST/GREATEST, not the raw
            # columns). Cancelled ones don't count, so history is kept and a
            # pair can reconnect later.
            models.UniqueConstraint(
                Least("member_a", "member_b"),
                Greatest("member_a", "member_b"),
                condition=~Q(status="cancelled"),
                name="one_active_connection_per_pair",
            ),
        ]

    def includes(self, user_id):
        return user_id in (self.member_a_id, self.member_b_id)

    def last_read_field(self, user_id):
        if user_id == self.member_a_id:
            return "member_a_last_read_at"
        if user_id == self.member_b_id:
            return "member_b_last_read_at"
        raise ValueError("Not a member of this connection.")

    def last_read_at_for(self, user_id):
        return getattr(self, self.last_read_field(user_id))

    def mark_read(self, user_id, at):
        """Record that user_id has seen this conversation up to `at`. Only ever
        moves forward, so a late or duplicate request can't un-read anything.
        Also bumps updated_at, which is what makes the member's other tabs and
        devices pick the change up on their next sync."""
        field = self.last_read_field(user_id)
        moved = (
            Connection.objects.filter(pk=self.pk)
            .filter(Q(**{f"{field}__isnull": True}) | Q(**{f"{field}__lt": at}))
            .update(**{field: at, "updated_at": timezone.now()})
        )
        if moved:
            setattr(self, field, at)
        return bool(moved)


ATTACHMENT_CHOICES = [
    ("resume", "Resume"),
]


class Message(models.Model):
    connection = models.ForeignKey(Connection, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sent_messages")
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    # A resume share shows up as a real message in the chat (not a separate
    # button elsewhere), so both people see it in the conversation and it
    # syncs like any other message. SET_NULL so an old share message still
    # renders (as "no longer available") if the resume is later replaced.
    attachment = models.CharField(max_length=20, choices=ATTACHMENT_CHOICES, blank=True)
    resume = models.ForeignKey("Resume", on_delete=models.SET_NULL, null=True, blank=True, related_name="share_messages")

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["connection", "created_at"])]


def resume_upload_path(instance, filename):
    return f"resumes/{instance.sender_id}/{filename}"


class Resume(models.Model):
    """A file sent straight from someone's computer into a chat message - not
    a profile fixture. Each share is its own upload, never reused or replaced
    in place, same as any other chat attachment."""

    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="shared_resumes")
    file = models.FileField(upload_to=resume_upload_path, storage=resume_storage)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    # Recorded at upload so showing a resume in a chat never has to ask the
    # storage provider - on R2, reading file.size is a network round trip,
    # and an open chat refreshes every few seconds.
    display_name = models.CharField(max_length=255, blank=True)
    size_bytes = models.PositiveIntegerField(null=True, blank=True)

    def save(self, *args, **kwargs):
        if self.file and not self.display_name:
            self.display_name = self.file.name.rsplit("/", 1)[-1]
        if self.file and self.size_bytes is None:
            self.size_bytes = self.file.size  # the upload is still local here, so this is free
        super().save(*args, **kwargs)
