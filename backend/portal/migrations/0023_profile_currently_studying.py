from django.db import migrations, models


def mark_existing_students(apps, schema_editor):
    # Everyone who isn't professional was a student before this field existed,
    # and only working members can offer referrals.
    Profile = apps.get_model("portal", "Profile")
    Profile.objects.filter(is_professional=False).update(currently_studying=True, referrals_available=False)


class Migration(migrations.Migration):

    dependencies = [
        ("portal", "0022_mentoring"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="currently_studying",
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(mark_existing_students, migrations.RunPython.noop),
    ]
