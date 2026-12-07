from django.db import migrations, models


def merge_legacy_roles(apps, schema_editor):
    employee_model = apps.get_model("liquidation", "Employee")
    employee_model.objects.using(schema_editor.connection.alias).filter(
        role__in=["dept_head", "finance", "auditor"]
    ).update(role="accounting_staff")


class Migration(migrations.Migration):

    dependencies = [
        ("liquidation", "0004_cashadvance_review_remarks"),
    ]

    operations = [
        migrations.RunPython(merge_legacy_roles),
        migrations.AlterField(
            model_name="employee",
            name="role",
            field=models.CharField(
                choices=[
                    ("admin", "Administrator"),
                    ("employee", "Employee"),
                    ("accounting_staff", "Accounting Staff"),
                ],
                default="employee",
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name="cashadvance",
            name="status",
            field=models.CharField(
                choices=[
                    ("pending", "Pending Accounting Review"),
                    ("approved", "Approved by Accounting"),
                    ("rejected", "Rejected"),
                    ("disbursed", "Disbursed"),
                ],
                default="pending",
                max_length=20,
            ),
        ),
    ]
