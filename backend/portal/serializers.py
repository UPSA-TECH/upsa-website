from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers

from .models import (
    REQUEST_TYPE_CHOICES,
    Certification,
    Connection,
    ConnectionRequest,
    Education,
    Message,
    Profile,
    WorkExperience,
)

MAX_RESUME_SIZE = 5 * 1024 * 1024
# Resume file types are checked from the file's contents - see resume_checks.py.

# Free-text caps. The database columns are unbounded TextFields, so without
# these a single member could store megabytes in a bio or message that then
# gets served to everyone who loads their profile or the conversation.
MAX_BIO_LENGTH = 2000
MAX_DESCRIPTION_LENGTH = 2000
MAX_REQUEST_MESSAGE_LENGTH = 600  # matches the request modal's own limit
MAX_MESSAGE_LENGTH = 4000
MAX_SKILLS = 30
MAX_SKILL_LENGTH = 50

# Earliest start year accepted on an education entry.
MIN_START_YEAR = 1950


# The server runs on UTC, but a member's "today" can be up to 14 hours ahead
# of it or 12 behind. Limits like "not in the future" use the furthest date
# that's already today somewhere, so picking the current month or year is
# never refused just because it hasn't reached UTC yet.
def latest_today():
    return (timezone.now() + timedelta(hours=14)).date()


def earliest_today():
    return (timezone.now() - timedelta(hours=12)).date()

MAX_AVATAR_SIZE = 20 * 1024 * 1024
ALLOWED_AVATAR_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}


def _size_label(num_bytes):
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes // 1024} KB"
    return f"{num_bytes / (1024 * 1024):.1f} MB"


class EducationSerializer(serializers.ModelSerializer):
    fieldOfStudy = serializers.CharField(source="field_of_study", required=False, allow_blank=True)
    startYear = serializers.IntegerField(source="start_year", min_value=MIN_START_YEAR)
    endYear = serializers.IntegerField(source="end_year", required=False, allow_null=True)
    currentlyStudying = serializers.BooleanField(source="currently_studying", required=False)

    class Meta:
        model = Education
        fields = ["id", "school", "degree", "fieldOfStudy", "startYear", "endYear", "currentlyStudying"]

    def validate_startYear(self, year):
        if year > latest_today().year + 1:
            raise serializers.ValidationError("That's too far ahead.")
        return year

    def validate(self, attrs):
        start = attrs.get("start_year", getattr(self.instance, "start_year", None))
        end = attrs.get("end_year", getattr(self.instance, "end_year", None))
        if start and end and end < start:
            raise serializers.ValidationError({"endYear": "The end year can't be before the start year."})
        return attrs


class WorkExperienceSerializer(serializers.ModelSerializer):
    jobTitle = serializers.CharField(source="job_title")
    employmentType = serializers.CharField(source="employment_type", required=False, allow_blank=True)
    startDate = serializers.DateField(source="start_date")
    endDate = serializers.DateField(source="end_date", required=False, allow_null=True)
    currentlyWorking = serializers.BooleanField(source="currently_working", required=False)

    class Meta:
        model = WorkExperience
        fields = ["id", "jobTitle", "company", "employmentType", "startDate", "endDate", "currentlyWorking", "description"]
        extra_kwargs = {"description": {"max_length": MAX_DESCRIPTION_LENGTH}}

    def validate_startDate(self, start):
        if start > latest_today():
            raise serializers.ValidationError("Your start date can't be in the future.")
        return start

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"endDate": "The end date can't be before the start date."})
        return attrs


class CertificationSerializer(serializers.ModelSerializer):
    issuingOrganization = serializers.CharField(source="issuing_organization", required=False, allow_blank=True)
    issueDate = serializers.DateField(source="issue_date", required=False, allow_null=True)
    expirationDate = serializers.DateField(source="expiration_date", required=False, allow_null=True)
    credentialUrl = serializers.URLField(source="credential_url", required=False, allow_blank=True)

    class Meta:
        model = Certification
        fields = ["id", "name", "issuingOrganization", "issueDate", "expirationDate", "credentialUrl"]


class ProfileSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source="user_id", read_only=True)
    bio = serializers.CharField(max_length=MAX_BIO_LENGTH, required=False, allow_blank=True)
    # The column is free-form JSON, so without this anything (an object,
    # nested lists, a huge blob) could be saved and then served to everyone
    # in Discover - where the frontend expects a short list of strings.
    skills = serializers.ListField(
        child=serializers.CharField(max_length=MAX_SKILL_LENGTH),
        max_length=MAX_SKILLS,
        required=False,
    )
    referralsAvailable = serializers.BooleanField(source="referrals_available", required=False)
    mentoringAvailable = serializers.BooleanField(source="mentoring_available", required=False)
    # How many connections the viewer shares with this member. The view works
    # it out for the whole page at once and passes it in through the context.
    mutualCount = serializers.SerializerMethodField()
    # Self-serve: a member can set this to True themselves, but only once
    # company + role are filled in (checked in update() below, since it needs
    # both the incoming and already-saved values). No admin review - see
    # Profile.is_professional's comment for why.
    isProfessional = serializers.BooleanField(source="is_professional", required=False)
    currentlyStudying = serializers.BooleanField(source="currently_studying", required=False)
    avatarUrl = serializers.SerializerMethodField()
    hasAvatar = serializers.SerializerMethodField()
    # Admin-only suspension - shown so the portal can tell the member, never
    # writable, or a suspended member could just PATCH it back off. The
    # member's own deactivate/reactivate switch is "hidden".
    deactivated = serializers.BooleanField(read_only=True)
    emailNotifications = serializers.BooleanField(source="email_notifications", required=False)
    onboardingComplete = serializers.BooleanField(source="onboarding_complete", read_only=True)
    termsAccepted = serializers.SerializerMethodField()
    # Write-only: {"acceptTerms": true} records acceptance now. There's no
    # way to un-accept - once sent it just stays true.
    acceptTerms = serializers.BooleanField(write_only=True, required=False)
    # Write-only: when switching to student moves a job that has no experience
    # entry yet, this is the start date of the entry that gets created.
    jobStartedOn = serializers.DateField(write_only=True, required=False, allow_null=True)
    # Write-only: a student's graduation year, stored as the end year of their
    # current education entry.
    graduationYear = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    # Write-only: the year they started, when a status change adds a new
    # education entry (required then, like the start of any entry).
    studyStartYear = serializers.IntegerField(write_only=True, required=False, allow_null=True, min_value=MIN_START_YEAR)
    # Read-only here - managed through their own /members/me/<kind>/ endpoints
    # below, not through a PATCH to the profile itself (each entry has its own
    # id to edit/delete, which doesn't fit a single flat profile PATCH).
    education = EducationSerializer(many=True, read_only=True)
    experience = WorkExperienceSerializer(many=True, read_only=True)
    certifications = CertificationSerializer(many=True, read_only=True)

    class Meta:
        model = Profile
        fields = [
            "id",
            "name",
            "headline",
            "university",
            "major",
            "company",
            "role",
            "industry",
            "location",
            "bio",
            "skills",
            "referralsAvailable",
            "mentoringAvailable",
            "mutualCount",
            "isProfessional",
            "currentlyStudying",
            "hidden",
            "deactivated",
            "avatarUrl",
            "hasAvatar",
            "emailNotifications",
            "onboardingComplete",
            "termsAccepted",
            "acceptTerms",
            "jobStartedOn",
            "graduationYear",
            "studyStartYear",
            "education",
            "experience",
            "certifications",
        ]

    def validate_skills(self, skills):
        # Skills render as React list keys, so drop repeats (first one wins).
        return list(dict.fromkeys(skill for skill in skills if skill))

    def get_mutualCount(self, obj):
        return self.context.get("mutual_counts", {}).get(obj.user_id, 0)

    def get_termsAccepted(self, obj):
        return obj.terms_accepted_at is not None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # A private preference: only the owner ever sees it.
        request = self.context.get("request")
        if request is None or request.user.id != instance.user_id:
            data.pop("emailNotifications", None)
        return data

    def get_avatarUrl(self, obj):
        return obj.avatar.url if obj.avatar else None

    def get_hasAvatar(self, obj):
        return bool(obj.avatar)

    REQUIRED_MESSAGES = {
        "university": "Add your university.",
        "major": "Add your major.",
        "company": "Add your company.",
        "role": "Add your job title.",
        "location": "Add your location.",
    }
    STATUS_FIELDS = {
        "student": ["university", "major"],
        "working": ["company", "role"],
        "both": ["company", "role", "university", "major"],
    }

    def _check_status(self, instance, validated_data):
        """Required fields per status and the referral rule. Mutates
        validated_data for the fields a status change has to clear."""

        def final(field):
            return validated_data.get(field, getattr(instance, field))

        is_professional = final("is_professional")
        changing_status = "is_professional" in validated_data or "currently_studying" in validated_data

        if changing_status:
            if not is_professional:
                status = "student"
            else:
                status = "both" if final("currently_studying") else "working"
            errors = {
                field: self.REQUIRED_MESSAGES[field]
                for field in self.STATUS_FIELDS[status] + ["location"]
                if not (final(field) or "").strip()
            }
            if errors:
                raise serializers.ValidationError(errors)
            if status == "student":
                validated_data["currently_studying"] = True
                # A student's old job would otherwise keep showing on their card.
                validated_data["company"] = ""
                validated_data["role"] = ""

        if not is_professional:
            if validated_data.get("referrals_available"):
                raise serializers.ValidationError({"referralsAvailable": "Only working members can offer referrals."})
            if changing_status:
                validated_data["referrals_available"] = False

    def validate_graduationYear(self, year):
        lowest, highest = earliest_today().year - 1, latest_today().year + 6
        if year is not None and not lowest <= year <= highest:
            raise serializers.ValidationError(f"Pick a year from {lowest} to {highest}.")
        return year

    def update(self, instance, validated_data):
        before = {
            # Only a brand-new profile has neither flag: there's no status yet to switch away from.
            "first": not instance.is_professional and not instance.currently_studying,
            "working": instance.is_professional,
            "studying": not instance.is_professional or instance.currently_studying,
            "company": instance.company.strip(),
            "role": instance.role.strip(),
            "university": instance.university.strip(),
        }
        changing_status = "is_professional" in validated_data or "currently_studying" in validated_data
        job_started_on = validated_data.pop("jobStartedOn", None)
        graduation_year = validated_data.pop("graduationYear", None)
        study_start_year = validated_data.pop("studyStartYear", None)
        if study_start_year and study_start_year > latest_today().year + 1:
            raise serializers.ValidationError({"studyStartYear": "That's too far ahead."})
        if study_start_year and graduation_year and graduation_year < study_start_year:
            raise serializers.ValidationError({"graduationYear": "Graduation can't be before you started."})
        if job_started_on and job_started_on > latest_today():
            raise serializers.ValidationError({"jobStartedOn": "That date is in the future."})

        self._check_status(instance, validated_data)
        will_be_student = not validated_data.get("is_professional", instance.is_professional)
        new_university = (validated_data.get("university", instance.university) or "").strip()
        university_changed = new_university.lower() != before["university"].lower()
        if will_be_student and (changing_status or university_changed) and graduation_year is None:
            raise serializers.ValidationError({"graduationYear": "Add your graduation year."})
        wants_listed = validated_data.get("is_professional")
        if wants_listed:
            company = validated_data.get("company", instance.company)
            role = validated_data.get("role", instance.role)
            if not (company or "").strip() or not (role or "").strip():
                raise serializers.ValidationError(
                    {"isProfessional": "Add a company and job title before listing yourself."}
                )
        accept_terms = validated_data.pop("acceptTerms", False)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if accept_terms and instance.terms_accepted_at is None:
            instance.terms_accepted_at = timezone.now()
        instance.refresh_onboarding_complete()
        with transaction.atomic():
            instance.save()
            # A missing start date raises in here, which undoes the save too.
            _sync_history(instance, before, changing_status, job_started_on, graduation_year, study_start_year)
        return instance


# --- Keeping Work experience and Education in step with status -------------
#
# Every step is safe to repeat: switching back and forth reopens the entry it
# just ended instead of adding another. Nothing is ever deleted.


def _sync_history(profile, before, changing_status, job_started_on, graduation_year, study_start_year):
    now_working = profile.is_professional
    now_studying = not profile.is_professional or profile.currently_studying
    company, role = profile.company.strip(), profile.role.strip()
    university, major = profile.university.strip(), profile.major.strip()
    company_changed = before["company"].lower() != company.lower()
    university_changed = before["university"].lower() != university.lower()

    if changing_status or company_changed or university_changed:
        was_working = before["working"] and not before["first"]
        was_studying = before["studying"] and not before["first"]
        switched_job = was_working and now_working and company_changed
        switched_school = was_studying and now_studying and university_changed

        if was_working and before["company"] and (not now_working or switched_job):
            if now_working:
                # Changing jobs: there's no form field for the old job's start.
                _end_job(profile, before["company"], before["role"], None, start_required=False)
            else:
                _end_job(profile, before["company"], before["role"], job_started_on)
        if now_working and company and (not was_working or switched_job):
            _ensure_current_job(profile, company, role, job_started_on)
        if was_studying and before["university"] and (not now_studying or switched_school):
            _finish_study(profile, before["university"])
        if now_studying and university and (not was_studying or switched_school):
            _ensure_current_study(profile, university, major, graduation_year, study_start_year)
            return

    # A student updating their graduation year.
    if graduation_year and not profile.is_professional and university:
        _ensure_current_study(profile, university, major, graduation_year, study_start_year)


def _current_jobs_at(profile, company):
    return profile.experience.filter(company__iexact=company).filter(
        Q(end_date__isnull=True) | Q(currently_working=True)
    )


def _ended_this_month(profile, company):
    today = timezone.localdate()
    return profile.experience.filter(
        company__iexact=company, end_date__year=today.year, end_date__month=today.month
    )


def _end_job(profile, company, role, started_on, start_required=True):
    """The job becomes a past role ending today, added if it isn't there."""
    current = _current_jobs_at(profile, company)
    if current.exists():
        current.update(end_date=timezone.localdate(), currently_working=False)
    elif not _ended_this_month(profile, company).exists():
        if start_required and not started_on:
            raise serializers.ValidationError({"jobStartedOn": f"Add when you started at {company}."})
        WorkExperience.objects.create(
            profile=profile, company=company, job_title=role, start_date=started_on, end_date=timezone.localdate()
        )


def _ensure_current_job(profile, company, role, started_on):
    """A current entry at this company: kept, reopened if it ended this month,
    or added (starting this month unless they said when)."""
    if _current_jobs_at(profile, company).exists():
        return
    recent = _ended_this_month(profile, company).first()
    if recent:
        recent.end_date = None
        recent.currently_working = True
        recent.save(update_fields=["end_date", "currently_working"])
        return
    WorkExperience.objects.create(
        profile=profile,
        company=company,
        job_title=role,
        start_date=started_on or timezone.localdate().replace(day=1),
        currently_working=True,
    )


def _current_study_at(profile, school):
    # An expected graduation year still counts as studying.
    return profile.education.filter(school__iexact=school).filter(
        Q(currently_studying=True) | Q(end_year__gt=timezone.localdate().year)
    )


def _finish_study(profile, school):
    _current_study_at(profile, school).update(end_year=timezone.localdate().year, currently_studying=False)


def _ensure_current_study(profile, school, major, graduation_year, start_year):
    """A current entry at this school: kept (with the new graduation year),
    reopened if it finished this year, or added."""
    current = _current_study_at(profile, school)
    if current.exists():
        if graduation_year:
            current.update(end_year=graduation_year, currently_studying=True)
        return
    finished = profile.education.filter(
        school__iexact=school, end_year=timezone.localdate().year, currently_studying=False
    )
    if major:
        finished = finished.filter(field_of_study__iexact=major)
    entry = finished.first()
    if entry:
        entry.currently_studying = True
        entry.end_year = graduation_year
        entry.save(update_fields=["currently_studying", "end_year"])
        return
    if not start_year:
        raise serializers.ValidationError({"studyStartYear": f"Add the year you started at {school}."})
    Education.objects.create(
        profile=profile,
        school=school,
        field_of_study=major,
        start_year=start_year,
        end_year=graduation_year,
        currently_studying=True,
    )


class ConnectionRequestSerializer(serializers.ModelSerializer):
    fromId = serializers.IntegerField(source="from_user_id", read_only=True)
    toId = serializers.IntegerField(source="to_user_id")
    requestType = serializers.ChoiceField(source="request_type", choices=REQUEST_TYPE_CHOICES)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    # When the status last changed - for an answered or expired request, when it ended.
    updatedAt = serializers.DateTimeField(source="updated_at", read_only=True)

    class Meta:
        model = ConnectionRequest
        fields = ["id", "fromId", "toId", "requestType", "message", "status", "createdAt", "updatedAt"]
        read_only_fields = ["id", "status"]
        extra_kwargs = {"message": {"max_length": MAX_REQUEST_MESSAGE_LENGTH}}


class ConnectionSerializer(serializers.ModelSerializer):
    requestId = serializers.IntegerField(source="request_id", read_only=True)
    memberIds = serializers.SerializerMethodField()
    lastMessage = serializers.SerializerMethodField()
    # When the requesting member last had this conversation open. Only ever
    # their own - the other member's read state isn't exposed (no read receipts).
    lastReadAt = serializers.SerializerMethodField()

    class Meta:
        model = Connection
        fields = ["id", "requestId", "memberIds", "status", "since", "lastMessage", "lastReadAt"]

    def get_lastReadAt(self, obj):
        request = self.context.get("request")
        if request is None or not obj.includes(request.user.id):
            return None
        # Returned raw, like lastMessage.createdAt, so both go through the same
        # JSON encoder and come out in the identical ISO format - the frontend
        # compares the two as strings.
        return obj.last_read_at_for(request.user.id)

    def get_lastMessage(self, obj):
        if obj.last_message_at is None:
            return None
        return {"text": obj.last_message_text, "senderId": obj.last_message_sender_id, "createdAt": obj.last_message_at}

    def get_memberIds(self, obj):
        return [obj.member_a_id, obj.member_b_id]


class MessageSerializer(serializers.ModelSerializer):
    connectionId = serializers.IntegerField(source="connection_id", read_only=True)
    senderId = serializers.IntegerField(source="sender_id", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    resumeId = serializers.SerializerMethodField()
    resumeFileName = serializers.SerializerMethodField()
    resumeSizeLabel = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "connectionId", "senderId", "text", "createdAt", "attachment", "resumeId", "resumeFileName", "resumeSizeLabel"]
        extra_kwargs = {"text": {"max_length": MAX_MESSAGE_LENGTH}}

    def get_resumeId(self, obj):
        return obj.resume_id

    # Both read the values stored on the Resume row (see Resume.save), never
    # the storage provider. Older rows from before those columns existed fall
    # back to the file itself once and are filled in by migration 0020.
    def get_resumeFileName(self, obj):
        if not obj.resume:
            return None
        return obj.resume.display_name or obj.resume.file.name.rsplit("/", 1)[-1]

    def get_resumeSizeLabel(self, obj):
        if not obj.resume:
            return None
        size = obj.resume.size_bytes
        return _size_label(size) if size is not None else None
