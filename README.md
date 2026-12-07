# Maptech Liquidation Management System

A starter full-stack project rebuilt around the eight supplied source files. It uses React + Vite (JavaScript) and Django REST Framework. SQLite is the default database so the system can be started without installing MySQL; MySQL configuration is included as an option.

## Included
- Repaired source modules (`models.py`, `services.py`, `workflow.py`, `permissions.py`, `tests.py`)
- Django project settings, URLs, admin, account authentication, serializers and API viewsets
- JWT login/refresh/logout, profile settings, and password-change endpoints
- User account management for administrators, including roles, employee details, active status, and password resets
- Role-aware dashboards and workspaces for cash advances, supporting documents, and reports
- Liquidation workflow with employee draft entry, receipt uploads, review actions, and printable forms
- Incomplete liquidation drafts can be saved; submission requires a filed date, cost center, and at least one complete expense with a positive amount. Receipt files remain optional.
- Cash advance requests require a cost center, request date, purpose, and positive requested amount.
- The three application roles are Administrator, Employee, and Accounting Staff. Accounting Staff can review organization-wide requests and liquidation records.
- Accounting Staff can approve or reject cash advance requests, record approved disbursements, and process liquidation reviews.
- Page transitions, cards, and lists use restrained motion and respect the operating system's reduced-motion preference
- Expense breakdown is computed on the server: returned cash and reimbursement are mutually exclusive
- Supplied original source copies are retained with `.original` names where appropriate

## Requirements
- Python 3.11 or newer
- Node.js 20 or newer
- Optional: MySQL 8 if you want to use MySQL instead of SQLite

## Windows setup (VS Code terminal / PowerShell)

### Quick start after setup
Open two terminals in the project folder.

**Terminal 1 - backend**
```powershell
cd backend
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_demo_accounts
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8001
```

**Terminal 2 - frontend**
```powershell
cd frontend
npm run dev -- --host 127.0.0.1
```

Open **http://127.0.0.1:5173/**.

Demo login:

| Username | Password |
| --- | --- |
| `admin` | `Demo@123` |
| `employee` | `Demo@123` |
| `accounting_staff` | `Demo@123` |

Both servers must remain running. If login fails, use the displayed backend error and verify that the frontend is using `http://127.0.0.1:8001/api` in `frontend/.env`.

### 1. Backend
```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py makemigrations liquidation
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 127.0.0.1:8001
```
Keep this terminal running at `http://127.0.0.1:8001/`.

### Demo accounts

To create demo accounts for every role, run:

```powershell
python manage.py seed_demo_accounts
```

The demo credentials are:

| Username | Role | Password |
| --- | --- | --- |
| `admin` | Administrator | `Demo@123` |
| `employee` | Employee | `Demo@123` |
| `accounting_staff` | Accounting Staff | `Demo@123` |

### 2. Create required starter records
Open `http://127.0.0.1:8001/admin/`, sign in with your superuser, then:
1. Add a Department (e.g. IT Department).
2. Add Expense Categories (Transportation, Meals, Accommodation, Supplies, Others).
3. Create a User account for each employee.
4. Add an Employee profile linked to each user, including employee ID, designation, department and role.

A regular user needs an Employee profile before creating liquidation drafts. Create at least one account with role `employee`; use Accounting Staff for review actions.

### 3. Frontend
Open a second terminal:
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```
Open `http://localhost:5173/`.

## API quick reference
- `POST /api/auth/login/` `{ "username": "...", "password": "..." }`
- `POST /api/auth/refresh/` `{ "refresh": "..." }`
- `POST /api/auth/logout/` `{ "refresh": "..." }`
- `GET /api/auth/me/`
- `PATCH /api/auth/me/` (update your first name, last name, and email)
- `POST /api/auth/change-password/`
- `GET/POST /api/auth/users/` and `GET/PATCH /api/auth/users/{id}/` (administrator only; account deletion is disabled)
- `GET/POST /api/liquidations/`
- `GET/PATCH/DELETE /api/liquidations/{id}/`
- `GET /api/liquidations/{id}/actions/`
- `POST /api/liquidations/{id}/transition/` `{ "action": "submit", "remarks": "" }`
- `GET/POST /api/cash-advances/`
- `POST /api/cash-advances/{id}/approve/` and `/reject/` (Accounting Staff; rejection requires `remarks`)
- `POST /api/cash-advances/{id}/disburse/` with `disbursement_date` and `disbursed_amount` (Accounting Staff)
- `GET /api/departments/`, `/api/expense-categories/`
- `GET/POST /api/documents/` (multipart upload)

## Liquidation workflow, form, and file transfer

The liquidation screen follows the supplied form: petty cash and cash advance numbers, employee and department details, disbursement details, expense dates and particulars, transportation, receipt flags/files, computed totals, settlement words, signature blocks, and required attachment list. Use **Print / PDF** on a record to print or save the form as a PDF. Reports can also be printed.

The workflow supports employee submit/resubmit and Accounting Staff review, settlement, approval, and completion. Rejections and returns require remarks. Available actions are shown on each record.

## Notes and important limitations
- This is a development-ready foundation, not a certified production deployment.
- The supplied files did not include a complete project, serializers, routing, database configuration, or finished screens; these have been added as a coherent scaffold.
- The database migration merges existing Department Head, Finance, and Auditor accounts into Accounting Staff. Back up the database before applying migrations in a deployed environment.
- The provided source's reference-number generator is retained; it can collide if two users create records simultaneously. Before production, replace it with a database-backed sequence or retry-safe allocator.
- Employee users can submit cash-advance requests; Accounting Staff review, approve or reject requests, and record disbursements. The supporting-document library is read-only; files are attached from liquidation drafts. The liquidation PDF is generated through the browser's print/save-as-PDF workflow.
- Configure HTTPS, a strong SECRET_KEY, secure cookie/storage strategy, backups, file-size/content validation, malware scanning, role-level object permissions, and audit-log retention before production. Browser localStorage JWT storage is convenient for a local prototype but should be reviewed for production security.
- SQLite is selected by default. To use MySQL, install a compatible MySQL driver (`pip install mysqlclient`), create the database, then set `DB_ENGINE=mysql` and database credentials in `backend/.env`.
