"""Fill a LOCAL development database with realistic fake portal data.

    python manage.py seed_demo            # replace any earlier seed data
    python manage.py seed_demo --clear    # just remove it
    python manage.py seed_demo --me user_2abc...   # link to a specific Clerk account

Refuses to run unless DEBUG is on, the database is local SQLite and uploads
go to local disk, so it can never write to production. Seeded members are
Django users named "seed:<slug>" with no Clerk account behind them: nobody can
sign in as them and they never receive notification emails.
"""
import os
from datetime import date, timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand, CommandError
from django.db import connection as db_connection
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate

from portal.models import Certification, Connection, ConnectionRequest, Education, Message, Profile, WorkExperience
from portal.views import upload_avatar
from users.models import ClerkIdentity

from ._avatar_art import avatar_png

SEED_PREFIX = "seed:"

# (slug, name, location, has_photo, referrals, kind-specific fields, bio, skills, education, jobs, certifications)
# Professionals have company + role; students have university + major.
# Education: (school, degree, field, start_year, end_year or None if current)
# Jobs: (title, company, type, "YYYY-MM" start, "YYYY-MM" end or None if current, description)
MEMBERS = [
    # ---- Professionals ----
    dict(
        slug="ayesha-siddiqui", name="Ayesha Siddiqui", location="Houston, TX", photo=True, referrals=True,
        company="Northwind Labs", role="Senior Software Engineer", industry="Software",
        headline="Backend engineer, happy to review resumes",
        bio="Eight years building backend systems, most recently payments infrastructure. I was the first in my family to "
        "work in tech and I'm glad to talk through internships, interviews, or picking a first job.",
        skills=["Python", "System design", "Distributed systems", "Interview prep", "Mentoring"],
        edu=[("The University of Texas at Austin", "B.S.", "Computer Science", 2012, 2016)],
        jobs=[
            ("Senior Software Engineer", "Northwind Labs", "Full-time", "2021-03", None, "Leads the payments ledger team."),
            ("Software Engineer", "Copperleaf Systems", "Full-time", "2016-07", "2021-02", "APIs and data pipelines."),
        ],
        certs=[("AWS Certified Solutions Architect - Associate", "Amazon Web Services", "2022-05")],
    ),
    dict(
        slug="bilal-ahmed", name="Bilal Ahmed", location="Chicago, IL", photo=True, referrals=True,
        company="Brightline Health", role="Product Manager", industry="Healthcare technology",
        headline="PM in digital health",
        bio="I moved from engineering into product management and love helping people figure out whether PM is for them. "
        "Ask me about case interviews, roadmaps, or working with doctors as customers.",
        skills=["Product strategy", "User research", "SQL", "Roadmapping"],
        edu=[("University of Illinois Urbana-Champaign", "B.S.", "Computer Engineering", 2011, 2015),
             ("Northwestern University", "MBA", "Technology Management", 2019, 2021)],
        jobs=[
            ("Product Manager", "Brightline Health", "Full-time", "2021-08", None, "Owns the patient scheduling product."),
            ("Software Engineer", "Prairie Point Software", "Full-time", "2015-06", "2019-08", ""),
        ],
    ),
    dict(
        slug="zainab-raza", name="Zainab Raza", location="New York, NY", photo=True, referrals=False,
        company="Harbor & Vale Capital", role="Investment Banking Associate", industry="Finance",
        headline="Investment banking, healthcare coverage",
        bio="Associate in healthcare M&A. Long hours, but I still make time to answer questions about breaking into "
        "finance from a non-target school, because that was me.",
        skills=["Financial modeling", "Valuation", "M&A", "Excel"],
        edu=[("Baruch College", "B.B.A.", "Finance", 2014, 2018)],
        jobs=[
            ("Investment Banking Associate", "Harbor & Vale Capital", "Full-time", "2021-07", None, ""),
            ("Investment Banking Analyst", "Harbor & Vale Capital", "Full-time", "2018-07", "2021-06", ""),
        ],
        certs=[("CFA Level I", "CFA Institute", "2020-02")],
    ),
    dict(
        slug="omar-farooq", name="Omar Farooq", location="Seattle, WA", photo=False, referrals=True,
        company="Lumen Analytics", role="Data Scientist", industry="Data & AI",
        headline="Data scientist working on forecasting",
        bio="I build forecasting models for retail clients. Self-taught statistics before grad school, so I'm happy to "
        "suggest a learning path if you're switching into data.",
        skills=["Machine learning", "Python", "Statistics", "Forecasting", "pandas"],
        edu=[("University of Washington", "M.S.", "Statistics", 2017, 2019)],
        jobs=[
            ("Data Scientist", "Lumen Analytics", "Full-time", "2019-09", None, "Demand forecasting and pricing models."),
            ("Data Analyst Intern", "Cascade Retail Group", "Internship", "2018-06", "2018-09", ""),
        ],
    ),
    dict(
        slug="hira-malik", name="Dr. Hira Malik", location="Detroit, MI", photo=True, referrals=False,
        company="Lakeside Medical Center", role="Resident Physician, Internal Medicine", industry="Healthcare",
        headline="PGY-2 internal medicine resident",
        bio="Second-year resident. I remember how opaque the pre-med path felt, so I'm glad to talk MCAT, shadowing, "
        "personal statements, and what residency is actually like.",
        skills=["Pre-med advising", "MCAT", "Clinical research", "Public speaking"],
        edu=[("University of Michigan", "B.S.", "Neuroscience", 2012, 2016),
             ("Wayne State University School of Medicine", "M.D.", "Medicine", 2017, 2021)],
        jobs=[("Resident Physician", "Lakeside Medical Center", "Full-time", "2023-07", None, "Internal medicine residency.")],
    ),
    dict(
        slug="usman-qureshi", name="Usman Qureshi", location="Dallas, TX", photo=True, referrals=True,
        company="Meridian Infrastructure", role="Civil Engineer", industry="Engineering",
        headline="Structural and transportation projects",
        bio="Licensed civil engineer working on highway and bridge projects across North Texas. Happy to explain the "
        "PE path and what employers look for in interns.",
        skills=["AutoCAD", "Structural analysis", "Project management", "Civil 3D"],
        edu=[("Texas A&M University", "B.S.", "Civil Engineering", 2013, 2017)],
        jobs=[
            ("Civil Engineer", "Meridian Infrastructure", "Full-time", "2019-01", None, ""),
            ("Engineer in Training", "Trinity Valley Engineering", "Full-time", "2017-06", "2018-12", ""),
        ],
        certs=[("Professional Engineer (PE)", "Texas Board of Professional Engineers", "2022-03")],
    ),
    dict(
        slug="sana-javed", name="Sana Javed", location="San Francisco, CA", photo=True, referrals=False,
        company="Pixelgrove Studio", role="Senior UX Designer", industry="Design",
        headline="Product designer, portfolio reviews welcome",
        bio="I design mobile apps and run portfolio reviews for new designers. Bring a case study and I'll give you "
        "honest feedback.",
        skills=["Figma", "UX research", "Prototyping", "Design systems"],
        edu=[("San Jose State University", "B.F.A.", "Graphic Design", 2012, 2016)],
        jobs=[
            ("Senior UX Designer", "Pixelgrove Studio", "Full-time", "2020-04", None, ""),
            ("UX Designer", "Baylight Apps", "Full-time", "2016-08", "2020-03", ""),
        ],
    ),
    dict(
        slug="faisal-khan", name="Faisal Khan", location="Washington, DC", photo=True, referrals=True,
        company="Crestline Partners", role="Management Consultant", industry="Consulting",
        headline="Strategy consulting, public sector",
        bio="Consultant on public sector and nonprofit strategy. I run mock case interviews for students and can refer "
        "strong candidates for our summer program.",
        skills=["Case interviews", "Strategy", "Public policy", "PowerPoint"],
        edu=[("Georgetown University", "B.S.F.S.", "International Economics", 2014, 2018)],
        jobs=[("Management Consultant", "Crestline Partners", "Full-time", "2018-08", None, "")],
    ),
    dict(
        slug="mariam-hussain", name="Mariam Hussain", location="Atlanta, GA", photo=False, referrals=False,
        company="Cedar Row Law Group", role="Immigration Attorney", industry="Legal",
        headline="Immigration attorney",
        bio="I practice immigration law, mostly employment visas and green cards. Glad to talk about law school, the bar, "
        "and what day-to-day legal work looks like.",
        skills=["Immigration law", "Legal writing", "LSAT prep"],
        edu=[("Emory University", "B.A.", "Political Science", 2010, 2014),
             ("Georgia State University College of Law", "J.D.", "Law", 2015, 2018)],
        jobs=[("Associate Attorney", "Cedar Row Law Group", "Full-time", "2018-10", None, "")],
    ),
    dict(
        slug="hamza-sheikh", name="Hamza Sheikh", location="Austin, TX", photo=True, referrals=True,
        company="Ironvale Systems", role="Cloud Security Engineer", industry="Cybersecurity",
        headline="Cloud security and incident response",
        bio="I secure cloud infrastructure and run incident response drills. If you're curious about security careers or "
        "certifications, I'm happy to help you prioritise.",
        skills=["Cloud security", "AWS", "Incident response", "Python", "Threat modeling"],
        edu=[("The University of Texas at Dallas", "B.S.", "Computer Science", 2014, 2018)],
        jobs=[
            ("Cloud Security Engineer", "Ironvale Systems", "Full-time", "2021-01", None, ""),
            ("Security Analyst", "Lonestar Health Network", "Full-time", "2018-06", "2020-12", ""),
        ],
        certs=[("CompTIA Security+", "CompTIA", "2018-09"), ("AWS Certified Security - Specialty", "Amazon Web Services", "2023-01")],
    ),
    dict(
        slug="noor-fatima", name="Noor Fatima", location="Philadelphia, PA", photo=True, referrals=False,
        company="CareWell Pharmacy", role="Clinical Pharmacist", industry="Healthcare",
        headline="Clinical pharmacist",
        bio="Hospital pharmacist turned community pharmacy lead. Ask me about PharmD programs, rotations and licensing.",
        skills=["Pharmacology", "Patient counseling", "Clinical rotations"],
        edu=[("Temple University", "Pharm.D.", "Pharmacy", 2013, 2019)],
        jobs=[("Clinical Pharmacist", "CareWell Pharmacy", "Full-time", "2019-08", None, "")],
    ),
    dict(
        slug="ali-rizvi", name="Ali Rizvi", location="Boston, MA", photo=True, referrals=False,
        company="Tiffin Tech", role="Founder & CEO", industry="Startups",
        headline="Founder, building meal-planning software",
        bio="Started Tiffin Tech after two years at a large tech company. I'm happy to talk fundraising, first hires, or "
        "whether to join a startup straight out of school.",
        skills=["Entrepreneurship", "Fundraising", "Product", "Hiring"],
        edu=[("Northeastern University", "B.S.", "Business Administration", 2011, 2016)],
        jobs=[
            ("Founder & CEO", "Tiffin Tech", "Full-time", "2020-02", None, ""),
            ("Product Analyst", "Harborview Software", "Full-time", "2016-07", "2020-01", ""),
        ],
    ),
    # ---- Students ----
    dict(
        slug="fatima-iqbal", name="Fatima Zahra Iqbal", location="New Brunswick, NJ", photo=True,
        university="Rutgers University", major="Computer Science", industry="Software",
        headline="CS junior looking for a summer internship",
        bio="Junior studying CS, treasurer of our UPSA chapter. Looking for software internships and trying to get better "
        "at technical interviews.",
        skills=["Java", "Python", "React", "Data structures"],
        edu=[("Rutgers University", "B.S.", "Computer Science", 2023, None)],
        jobs=[("Teaching Assistant, Intro to CS", "Rutgers University", "Part-time", "2025-01", None, "")],
    ),
    dict(
        slug="ahmed-nawaz", name="Ahmed Nawaz", location="Houston, TX", photo=True,
        university="University of Houston", major="Mechanical Engineering", industry="Engineering",
        headline="MechE sophomore, interested in energy",
        bio="Sophomore in mechanical engineering on the formula SAE team. Curious about energy and manufacturing careers.",
        skills=["SolidWorks", "MATLAB", "CAD"],
        edu=[("University of Houston", "B.S.", "Mechanical Engineering", 2024, None)],
    ),
    dict(
        slug="laiba-chaudhry", name="Laiba Chaudhry", location="Ann Arbor, MI", photo=True,
        university="University of Michigan", major="Biology", industry="Healthcare",
        headline="Pre-med, applying next cycle",
        bio="Pre-med biology major volunteering at a free clinic. Planning to take the MCAT this spring and would love "
        "advice from anyone who's been through it.",
        skills=["Research", "Lab techniques", "Volunteering"],
        edu=[("University of Michigan", "B.S.", "Biology", 2022, None)],
        jobs=[("Undergraduate Research Assistant", "Michigan Medicine", "Part-time", "2024-09", None, "")],
    ),
    dict(
        slug="saad-mirza", name="Saad Mirza", location="Atlanta, GA", photo=False,
        university="Georgia Institute of Technology", major="Industrial Engineering", industry="Operations",
        headline="ISyE student, supply chain enthusiast",
        bio="Industrial engineering student interested in supply chain and operations research.",
        skills=["Excel", "Python", "Optimization"],
        edu=[("Georgia Institute of Technology", "B.S.", "Industrial Engineering", 2023, None)],
        jobs=[("Supply Chain Intern", "Peachtree Logistics", "Internship", "2025-05", "2025-08", "")],
    ),
    dict(
        slug="amna-tariq", name="Amna Tariq", location="New York, NY", photo=True,
        university="New York University", major="Economics", industry="Finance",
        headline="Econ major exploring finance and policy",
        bio="Economics major deciding between finance and economic policy. Always up for a coffee chat.",
        skills=["Econometrics", "Stata", "Excel", "Writing"],
        edu=[("New York University", "B.A.", "Economics", 2023, None)],
    ),
    dict(
        slug="rayyan-butt", name="Rayyan Butt", location="Champaign, IL", photo=True,
        university="University of Illinois Urbana-Champaign", major="Computer Engineering", industry="Hardware",
        headline="CompE student into embedded systems",
        bio="Computer engineering student building embedded projects. Interested in chip design and robotics.",
        skills=["C", "Embedded systems", "Verilog", "Robotics"],
        edu=[("University of Illinois Urbana-Champaign", "B.S.", "Computer Engineering", 2022, None)],
        jobs=[("Hardware Engineering Intern", "Prairie Silicon", "Internship", "2025-05", "2025-08", "")],
    ),
    dict(
        slug="maham-aslam", name="Maham Aslam", location="Richardson, TX", photo=True,
        university="The University of Texas at Dallas", major="Information Systems", industry="Technology consulting",
        headline="ITS student, aspiring consultant",
        bio="Information systems student and UPSA events lead. Looking at tech consulting and business analyst roles.",
        skills=["SQL", "Tableau", "Business analysis"],
        edu=[("The University of Texas at Dallas", "B.S.", "Information Technology and Systems", 2023, None)],
    ),
    dict(
        slug="danish-akhtar", name="Danish Akhtar", location="Boston, MA", photo=False,
        university="Northeastern University", major="Data Science", industry="Data & AI",
        headline="Data science co-op student",
        bio="Data science student between co-ops. Working on a project predicting transit delays.",
        skills=["Python", "Machine learning", "SQL"],
        edu=[("Northeastern University", "B.S.", "Data Science", 2022, None)],
        jobs=[("Data Science Co-op", "Bay State Transit Authority", "Co-op", "2025-01", "2025-06", "")],
    ),
    dict(
        slug="iqra-shah", name="Iqra Shah", location="Los Angeles, CA", photo=True,
        university="University of California, Los Angeles", major="Psychology", industry="Mental health",
        headline="Psych major, interested in clinical work",
        bio="Psychology student volunteering on a crisis line. Considering clinical psychology PhD programs.",
        skills=["Research methods", "SPSS", "Peer counseling"],
        edu=[("University of California, Los Angeles", "B.A.", "Psychology", 2023, None)],
    ),
    dict(
        slug="zoya-haider", name="Zoya Haider", location="Philadelphia, PA", photo=True,
        university="Temple University", major="Pharmacy", industry="Healthcare",
        headline="PharmD candidate",
        bio="First-year PharmD student. Looking for advice on rotations and residencies.",
        skills=["Pharmacology", "Patient care"],
        edu=[("Temple University", "Pharm.D.", "Pharmacy", 2025, None)],
    ),
    dict(
        slug="hassan-abbasi", name="Hassan Abbasi", location="State College, PA", photo=True,
        university="Penn State University", major="Finance", industry="Finance",
        headline="Finance student, investment club",
        bio="Finance major and portfolio manager in our student investment club. Recruiting for banking internships.",
        skills=["Financial modeling", "Excel", "Valuation"],
        edu=[("Penn State University", "B.S.", "Finance", 2023, None)],
    ),
    dict(
        slug="mehwish-anwar", name="Mehwish Anwar", location="Seattle, WA", photo=True,
        university="University of Washington", major="Human Centered Design & Engineering", industry="Design",
        headline="HCDE student, UX research",
        bio="Design student focused on accessible interfaces. Building my first UX portfolio.",
        skills=["Figma", "Usability testing", "Accessibility"],
        edu=[("University of Washington", "B.S.", "Human Centered Design & Engineering", 2023, None)],
    ),
    dict(
        slug="talha-saleem", name="Talha Saleem", location="College Station, TX", photo=False,
        university="Texas A&M University", major="Petroleum Engineering", industry="Energy",
        headline="Petroleum engineering, curious about renewables",
        bio="Petroleum engineering student thinking about a move into renewable energy.",
        skills=["Reservoir engineering", "MATLAB"],
        edu=[("Texas A&M University", "B.S.", "Petroleum Engineering", 2022, None)],
    ),
]

# Message threads between you and some of your connections, oldest first.
# ("me" | "them", minutes before now, text)
THREADS = {
    "ayesha-siddiqui": [
        ("me", 60 * 24 * 17, "Hi Ayesha, thanks for accepting! I'm applying for backend internships and would love your take on my resume."),
        ("them", 60 * 24 * 17 - 95, "Of course, happy to help. Send it over whenever you're ready."),
        ("me", 60 * 24 * 16, "Thank you! Also, how did you prepare for system design interviews?"),
        ("them", 60 * 24 * 16 - 40, "Honestly, mostly by designing small versions of things I used every day and explaining them out loud."),
        ("them", 60 * 24 * 16 - 38, "For an internship they'll care more about fundamentals, so don't over-index on it."),
        ("me", 60 * 24 * 2, "That makes sense. I got a first round at a fintech company!"),
        ("them", 130, "That's great news! Want to do a mock interview this weekend?"),
    ],
    "omar-farooq": [
        ("them", 60 * 24 * 8, "Hey! Saw you're interested in data science. What are you working on right now?"),
        ("me", 60 * 24 * 8 - 300, "Mostly coursework, plus a small project on campus bus delays."),
        ("them", 60 * 24 * 7, "Nice, that's a great portfolio project. Put the code on GitHub with a short write-up."),
        ("me", 60 * 22, "Will do, thanks Omar!"),
    ],
    "fatima-iqbal": [
        ("them", 60 * 24 * 4, "Hi! Are you going to the chapter meetup next Friday?"),
        ("me", 60 * 24 * 4 - 15, "Yes! Are you organising it?"),
        ("them", 60 * 24 * 4 - 20, "Helping with food. We still need someone to bring a speaker for the career panel."),
        ("me", 60 * 24 * 3, "I can ask a couple of people from the portal."),
        ("them", 20, "Amazing, thank you!! Let me know who's in."),
    ],
    "hamza-sheikh": [
        ("me", 60 * 24 * 2, "Hi Hamza, which security certification would you start with as a student?"),
        ("them", 60 * 24 * 1, "Security+ is a solid first one. Pair it with a homelab project so you have something to talk about."),
    ],
}

# Seeded pairs who know each other, so their profiles feel lived-in.
# (from, to, status, days ago)
SEED_PAIRS = [
    ("fatima-iqbal", "ayesha-siddiqui", "accepted", 40),
    ("laiba-chaudhry", "hira-malik", "accepted", 25),
    ("hassan-abbasi", "zainab-raza", "accepted", 33),
    ("maham-aslam", "faisal-khan", "accepted", 12),
    ("mehwish-anwar", "sana-javed", "accepted", 9),
    ("danish-akhtar", "omar-farooq", "accepted", 6),
    ("ahmed-nawaz", "usman-qureshi", "pending", 3),
    ("amna-tariq", "zainab-raza", "pending", 2),
    ("rayyan-butt", "hamza-sheikh", "declined", 15),
]


def _month(value):
    year, month = value.split("-")
    return date(int(year), int(month), 1)


def _avatar_request(user, png, seed):
    request = APIRequestFactory().post(
        "/api/members/me/avatar/",
        {"file": SimpleUploadedFile(f"{seed}.png", png, content_type="image/png")},
        format="multipart",
        HTTP_HOST="localhost",
    )
    force_authenticate(request, user=user)
    return request


class Command(BaseCommand):
    help = "Seed the LOCAL database with fake members, requests, connections and messages. Never runs against production."

    def add_arguments(self, parser):
        parser.add_argument(
            "--me",
            help="Your Clerk user id (user_...) to link the data to. Default: the newest local account that finished onboarding.",
        )
        parser.add_argument("--clear", action="store_true", help="Remove previously seeded data and stop.")

    # --- safety ----------------------------------------------------------

    def _refuse_unless_local(self):
        problems = []
        if not settings.DEBUG:
            problems.append("DEBUG is off. Set DJANGO_DEBUG=True in backend/.env.")
        database_url = os.environ.get("DATABASE_URL", "")
        if database_url and not database_url.lower().startswith("sqlite:"):
            problems.append("DATABASE_URL points to a non-SQLite database. Unset it to use the local db.sqlite3.")
        if db_connection.vendor != "sqlite":
            problems.append(f"The database is {db_connection.vendor}, not local SQLite.")
        if getattr(settings, "R2_ENABLED", False) or not isinstance(Profile._meta.get_field("avatar").storage, FileSystemStorage):
            problems.append("Uploads go to Cloudflare R2. Remove the R2_* variables so photos are saved to local disk.")
        if problems:
            raise CommandError("Refusing to seed - this only runs against a local development database.\n  - " + "\n  - ".join(problems))

    # --- main ------------------------------------------------------------

    def handle(self, *args, **options):
        self._refuse_unless_local()
        User = get_user_model()

        with transaction.atomic():
            removed, _ = User.objects.filter(username__startswith=SEED_PREFIX).delete()
            if options["clear"]:
                self.stdout.write(self.style.SUCCESS("Removed earlier seed data." if removed else "No seed data to remove."))
                return

            me = self._find_me(options.get("me"))
            members = {spec["slug"]: self._create_member(User, spec, i) for i, spec in enumerate(MEMBERS)}
            for sender, recipient, status, days in SEED_PAIRS:
                self._link(members[sender], members[recipient], status, timezone.now() - timedelta(days=days))
            if me:
                self._link_to_me(me, members)

        with_photo = sum(1 for spec in MEMBERS if spec["photo"])
        self.stdout.write(self.style.SUCCESS(f"Seeded {len(MEMBERS)} members ({with_photo} with a photo, {len(MEMBERS) - with_photo} without)."))
        if me:
            self.stdout.write(f"Linked to your account: {getattr(me, 'profile', None) and me.profile.name or me.username}.")
        else:
            self.stdout.write(self.style.WARNING(
                "No local account found, so nothing was linked to you. Sign in to the portal at "
                "http://localhost:3000/portal once, finish onboarding, then run this command again."
            ))

    def _find_me(self, clerk_id):
        identities = ClerkIdentity.objects.select_related("user")
        if clerk_id:
            identity = identities.filter(clerk_id=clerk_id).first()
            if identity is None:
                raise CommandError(f"No local account with Clerk id {clerk_id}. Sign in once at http://localhost:3000/portal first.")
            return identity.user
        # Prefer a real, finished account over half-set-up test sign-ins.
        identity = identities.order_by(F("user__profile__onboarding_complete").desc(nulls_last=True), "-user_id").first()
        return identity.user if identity else None

    def _create_member(self, User, spec, index):
        user = User(username=f"{SEED_PREFIX}{spec['slug']}")
        user.set_unusable_password()
        user.save()
        is_pro = "company" in spec
        profile = Profile.objects.create(
            user=user,
            name=spec["name"],
            headline=spec["headline"],
            university=spec.get("university", ""),
            major=spec.get("major", ""),
            company=spec.get("company", ""),
            role=spec.get("role", ""),
            industry=spec.get("industry", ""),
            location=spec["location"],
            bio=spec["bio"],
            skills=spec["skills"],
            referrals_available=spec.get("referrals", False),
            # Every other seeded member, so both pills and the filter have something to show.
            mentoring_available=index % 2 == 0,
            is_professional=is_pro,
            # A few seeded professionals are still studying, so all three statuses show up.
            currently_studying=not is_pro or (index % 4 == 1 and bool(spec.get("university"))),
            email_notifications=False,
            terms_accepted_at=timezone.now(),
        )
        for school, degree, field, start, end in spec.get("edu", []):
            Education.objects.create(
                profile=profile, school=school, degree=degree, field_of_study=field,
                start_year=start, end_year=end, currently_studying=end is None,
            )
        for title, company, kind, start, end, description in spec.get("jobs", []):
            WorkExperience.objects.create(
                profile=profile, job_title=title, company=company, employment_type=kind,
                start_date=_month(start), end_date=_month(end) if end else None,
                currently_working=end is None, description=description,
            )
        for name, issuer, issued in spec.get("certs", []):
            Certification.objects.create(profile=profile, name=name, issuing_organization=issuer, issue_date=_month(issued))

        if spec["photo"]:
            # Through the real upload view, so the photo is validated, resized
            # and stored exactly like one a member uploads.
            response = upload_avatar(_avatar_request(user, avatar_png(f"{spec['slug']}-{index}"), spec["slug"]))
            if response.status_code != 201:
                raise CommandError(f"Avatar upload failed for {spec['name']}: {response.data}")
        else:
            profile.refresh_onboarding_complete()
            profile.save(update_fields=["onboarding_complete"])
        return user

    def _link(self, sender, recipient, status, at, connection_status="active"):
        """A request (and, if accepted, its connection) dated `at`."""
        req = ConnectionRequest.objects.create(
            from_user=sender, to_user=recipient, request_type="connect", status=status,
            message="Hi! I'd love to connect and hear about your path.",
        )
        ConnectionRequest.objects.filter(pk=req.pk).update(created_at=at, updated_at=at)
        if status != "accepted":
            return req, None
        conn = Connection.objects.create(request=req, member_a=sender, member_b=recipient, status=connection_status)
        Connection.objects.filter(pk=conn.pk).update(since=at, updated_at=at)
        conn.refresh_from_db()
        return req, conn

    def _link_to_me(self, me, m):
        now = timezone.now()
        days = lambda n: now - timedelta(days=n)  # noqa: E731

        # Active connections, some sent by you and some by them.
        connections = {
            "ayesha-siddiqui": self._link(me, m["ayesha-siddiqui"], "accepted", days(18))[1],
            "omar-farooq": self._link(m["omar-farooq"], me, "accepted", days(9))[1],
            "fatima-iqbal": self._link(m["fatima-iqbal"], me, "accepted", days(5))[1],
            "hamza-sheikh": self._link(me, m["hamza-sheikh"], "accepted", days(3))[1],
        }
        self._link(m["saad-mirza"], me, "accepted", days(1))
        # An old connection that was later cancelled (outside the 30-day activity window).
        self._link(me, m["sana-javed"], "accepted", days(45), connection_status="cancelled")

        # Incoming requests waiting on you.
        for slug, ago, text in [
            ("bilal-ahmed", timedelta(hours=5), "Hi! I saw you're in our UPSA network. Happy to chat about product roles if that's useful."),
            ("danish-akhtar", timedelta(days=1), "Hey, I'm also into data science. Would be great to connect!"),
            ("laiba-chaudhry", timedelta(days=2), "Hi! We're in the same region, would love to connect for the next chapter event."),
        ]:
            req = ConnectionRequest.objects.create(from_user=m[slug], to_user=me, request_type="connect", message=text)
            ConnectionRequest.objects.filter(pk=req.pk).update(created_at=now - ago, updated_at=now - ago)

        # Your outgoing requests.
        for slug, kind, status, ago, text in [
            ("faisal-khan", "referral", "pending", timedelta(days=2),
             "Hi Faisal, I'm applying to Crestline's summer program and would be grateful for a referral if you think I'm a fit."),
            ("usman-qureshi", "connect", "pending", timedelta(hours=26), "Hi Usman, I'd love to hear how you got your PE license."),
            ("zainab-raza", "connect", "declined", timedelta(days=12), "Hi Zainab, could we chat about recruiting for banking?"),
        ]:
            req = ConnectionRequest.objects.create(from_user=me, to_user=m[slug], request_type=kind, status=status, message=text)
            ConnectionRequest.objects.filter(pk=req.pk).update(created_at=now - ago, updated_at=now - ago)
        # One you declined.
        req = ConnectionRequest.objects.create(from_user=m["hassan-abbasi"], to_user=me, request_type="connect", status="declined",
                                               message="Hi, want to connect?")
        ConnectionRequest.objects.filter(pk=req.pk).update(created_at=days(20), updated_at=days(19))

        for slug, lines in THREADS.items():
            self._thread(connections[slug], me, m[slug], lines, now)

    def _thread(self, conn, me, them, lines, now):
        last_at = last_text = last_sender = None
        my_last_at = their_last_at = None
        for who, minutes_ago, text in lines:
            sender = me if who == "me" else them
            at = now - timedelta(minutes=minutes_ago)
            msg = Message.objects.create(connection=conn, sender=sender, text=text)
            Message.objects.filter(pk=msg.pk).update(created_at=at)
            last_at, last_text, last_sender = at, text, sender
            if sender == me:
                my_last_at = at
            else:
                their_last_at = at

        # You've read up to your own last message, so a thread whose newest
        # message is theirs shows as unread - except Fatima's, which you've opened.
        my_read = last_at if them.username.endswith("fatima-iqbal") else my_last_at
        their_read = their_last_at if last_sender == me else last_at
        reads = {conn.last_read_field(me.id): my_read, conn.last_read_field(them.id): their_read}
        Connection.objects.filter(pk=conn.pk).update(
            last_message_at=last_at, last_message_text=last_text[:140], last_message_sender_id=last_sender.id,
            updated_at=last_at, **reads,
        )
