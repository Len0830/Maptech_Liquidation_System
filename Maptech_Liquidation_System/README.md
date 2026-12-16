# Maptech Liquidation Management System

A React and Django app for employee liquidations, cash advances, and reviews. SQLite is used by default.

## Requirements

- Python 3.11+
- Node.js 20+

## Run locally (Windows PowerShell)

Run these commands from the folder containing this README.

### Backend

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py seed_demo_accounts
python manage.py runserver
```

The backend runs at <http://127.0.0.1:8000/>.

### Frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open <http://localhost:5173/>.

## Demo login

All demo accounts use the password `Demo@123`:

- `admin`
- `employee`
- `dept_head`
- `finance`
- `auditor`

Use the admin account at <http://127.0.0.1:8000/admin/> to add departments, expense categories, and employee profiles. Employees need a profile to submit liquidations.

This setup is for local development only. Replace demo credentials and review security settings before production use.
