# Employee Management System

## 1. Project Overview

The Employee Management System (EMS) is a role-based web application for employee records, attendance, and onboarding. The frontend is served by Nginx, which also routes API requests to an Express backend. The backend stores application data in PostgreSQL through Prisma.

The current roles are `ADMIN`, `HR`, and `EMPLOYEE`. Management pages and API operations are protected by authentication and server-side role checks.

## 2. Features Implemented

### Admin

- View dashboard KPIs for total employees, active employees, and onboarding in progress.
- Create, view, update, and change the status of employee records.
- Create employee login accounts as part of employee creation. The generated temporary password is returned once and must be changed on first login.
- Manage departments and view the employees assigned to a department.
- View and maintain attendance records, including recording and correcting attendance.
- Review onboarding records and checklist progress; review and download submitted onboarding documents.

### HR

HR has the same employee, department, attendance, and onboarding management access as Admin in the current implementation.

- View dashboard KPIs for employees explicitly marked present or absent today, and onboarding in progress.
- Manage employee records and departments.
- View, record, and correct attendance.
- Review onboarding tasks and submitted documents.

### Employee

- View personal dashboard KPIs for present days, worked hours, and onboarding progress.
- View and update their own employee profile.
- Check in and check out, and view their own attendance history.
- View onboarding checklist progress and upload onboarding documents.
- Change a temporary password at first login before accessing other protected pages.

## 3. Technology Stack

- **Frontend:** React, TypeScript, Vite, React Router, Axios
- **Backend:** Node.js 22, Express, TypeScript, Zod
- **Database and ORM:** PostgreSQL 16, Prisma 6
- **Authentication:** JWT bearer access tokens and bcryptjs password hashing
- **Infrastructure:** Docker Compose and Nginx

## 4. System Architecture

```text
Browser
  |
  | http://employee.stpl:80
  v
Nginx reverse proxy (Compose service: proxy)
  |                         |
  | /                       | /api/
  v                         v
React frontend :80       Express backend :5000
                              |
                              | Prisma
                              v
                       PostgreSQL :5432
```

- Only the `proxy` service publishes a host port (`80:80`). The frontend, backend, and database are reached through the private Docker Compose network.
- Nginx forwards `/api/` requests to the backend and all other requests to the frontend.
- PostgreSQL data is stored in the `postgres_data` named volume.
- Onboarding document files are stored in the `onboarding_uploads` named volume.
- In the container startup sequence, the backend applies deployed Prisma migrations, runs the guarded seed script, and then starts the API server.
- The Compose Nginx configuration serves HTTP. HTTPS/TLS is not configured in this repository.

## 5. Project Directory Structure

```text
.
├── backend/
│   ├── prisma/
│   │   ├── migrations/       # Checked-in database migrations
│   │   ├── schema.prisma     # Prisma models and enums
│   │   └── seed.ts           # Guarded initial sample data
│   ├── src/
│   │   ├── config/           # Runtime environment validation
│   │   ├── controllers/      # HTTP request handlers
│   │   ├── lib/              # Shared infrastructure, including Prisma
│   │   ├── middleware/       # Authentication, authorization, uploads
│   │   ├── routes/           # Express route groups
│   │   ├── services/         # Business logic and database operations
│   │   ├── types/            # Express and application types
│   │   ├── validation/       # Zod request schemas
│   │   ├── app.ts            # Express app and route registration
│   │   └── server.ts         # API server entry point
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/              # Shared Axios instance
│   │   ├── components/       # Shared layout and UI components
│   │   ├── context/          # Authentication context
│   │   ├── pages/            # Dashboard and application pages
│   │   ├── routes/           # Routing and route protection
│   │   └── services/         # Frontend API service types
│   ├── Dockerfile
│   └── package.json
├── nginx/
│   └── nginx.conf            # Reverse proxy and upload-size limit
├── .env.example              # Safe environment-variable template
├── docker-compose.yml
└── README.md
```

## 6. Prerequisites

- Windows with Docker Desktop configured to run Linux containers and Docker Compose v2.
- Git and Git Bash (commands below use Git Bash syntax).
- A web browser.
- Host port `80` must be available.
- Administrator access to edit the Windows hosts file.
- Node.js 22 and npm are only needed if you want to run the frontend or backend outside Docker.

## 7. Local Docker Setup

Run these commands in Git Bash:

```bash
git clone https://github.com/Shrey324/employee-management-system.git
cd employee-management-system
cp .env.example .env
```

Edit the new root `.env` file before starting the services. **Replace every example password and secret with unique, strong values; do not commit `.env`.** The root `.gitignore` excludes it. The example environment file is for reference and its values are not suitable for real deployments.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Prisma connection string. In Compose, the database host is `db`; keep its username, password, and database name aligned with the `POSTGRES_*` variables. If the database username or password contains special characters, URL-encode those characters when placing them in the connection string. |
| `POSTGRES_USER` | PostgreSQL user created by the database container. |
| `POSTGRES_PASSWORD` | Password for the PostgreSQL user. Replace the sample value. |
| `POSTGRES_DB` | PostgreSQL database name. |
| `JWT_SECRET` | Secret used to sign access tokens. The backend requires at least 32 characters; use a unique, randomly generated value. |
| `PORT` | Backend listening port inside the Compose network; the provided setup uses `5000`. It is not published directly to the host. |
| `SEED_ON_EMPTY_DATABASE` | Must be exactly `true` to permit sample-data seeding on an empty production database. |
| `SEED_ADMIN_PASSWORD` | Password for the seeded Admin account; must be at least 12 characters. |
| `SEED_HR_PASSWORD` | Password for the seeded HR account; must be at least 12 characters. |
| `SEED_EMPLOYEE_PASSWORD` | Password used by the seeded employee accounts; must be at least 12 characters. |

The Compose backend runs with `NODE_ENV=production`. On an empty database, set `SEED_ON_EMPTY_DATABASE=true` when you intend to initialize the sample accounts and records. If any `User` already exists, the seed script exits successfully without modifying the existing database. If the database is empty and production seeding is not explicitly enabled, startup fails safely rather than inserting sample data.

Add the hostname to the Windows hosts file:

1. Open Notepad **as Administrator**.
2. Open `C:\Windows\System32\drivers\etc\hosts` (change the file picker filter to show all files if needed).
3. Add this line and save:

   ```text
   127.0.0.1 employee.stpl
   ```

Build and start the application from the repository root:

```bash
docker compose up --build
```

On the first start, Compose waits for PostgreSQL to become healthy. The backend then applies migrations, runs the seed script, and starts the API. Open [http://employee.stpl](http://employee.stpl).

## 8. Seed Accounts

The seed script creates these sample login email addresses:

| Role | Email | Password environment variable |
| --- | --- | --- |
| Admin | `admin@ems.example` | `SEED_ADMIN_PASSWORD` |
| HR | `hr@ems.example` | `SEED_HR_PASSWORD` |
| Employee | `employee1@ems.example` through `employee6@ems.example` | `SEED_EMPLOYEE_PASSWORD` |

The six seeded employee accounts use the same configured employee seed password. The actual passwords are supplied through environment variables and are intentionally not documented here. Seed passwords must be at least 12 characters; the seed script hashes them before storing them. Some sample records include attendance history and an in-progress onboarding checklist.

## 9. API Overview

The API base path is `/api`. Protected routes require an `Authorization: Bearer <access-token>` header. Request bodies and query parameters are validated on applicable endpoints. Role authorization is enforced by backend middleware; frontend route protection is not a substitute for API authorization.

| Group | Available routes |
| --- | --- |
| Authentication | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password` |
| Dashboard | `GET /api/dashboard/summary` |
| Employees | `GET /api/employees`, `POST /api/employees`, `GET /api/employees/:id`, `PATCH /api/employees/:id`, `PATCH /api/employees/:id/status`, `GET /api/employees/me`, `PATCH /api/employees/me` |
| Departments | `GET /api/departments`, `POST /api/departments`, `GET /api/departments/:id`, `PATCH /api/departments/:id`, `DELETE /api/departments/:id` |
| Attendance | `POST /api/attendance/check-in`, `POST /api/attendance/check-out`, `GET /api/attendance`, `POST /api/attendance`, `GET /api/attendance/me`, `GET /api/attendance/:id`, `PATCH /api/attendance/:id` |
| Onboarding | `GET /api/onboarding`, `GET /api/onboarding/:id`, `PATCH /api/onboarding/tasks/:taskId`, `GET /api/onboarding/me`, `GET /api/onboarding/me/documents`, `POST /api/onboarding/me/documents`, `GET /api/onboarding/:id/documents`, `GET /api/onboarding/documents/:documentId/download`, `PATCH /api/onboarding/documents/:documentId/review` |
| Health | `GET /api/health/live`, `GET /api/health` |

Admin and HR can access employee, department, attendance-management, and onboarding-management operations. Employees can access their own profile, attendance, and onboarding operations. The dashboard summary fields depend on the authenticated role.

Login returns a JWT bearer access token. Newly created employee accounts are required to change their temporary password before accessing normal protected APIs. `GET /api/auth/me` remains available to identify that state; `POST /api/auth/change-password` completes the change. Accounts linked to employees in `EXITED` status are not permitted to authenticate.

There are database models for leave and exit workflows, but no leave or exit API route groups are currently registered.

## 10. Database Overview and Migrations

The PostgreSQL schema is defined in `backend/prisma/schema.prisma`. It includes:

- Users, roles, account status, employees, departments, and employee-manager relationships.
- Attendance policies, working days, attendance records, and attendance corrections.
- Leave requests and leave balances.
- Onboarding templates, task templates, onboarding records, tasks, and document metadata.
- Exit templates, exit records, and exit tasks.
- Holidays and audit-log records.

Enums represent fixed roles and workflow statuses. The schema contains the data structures for leave and exit, but their API workflows are not currently implemented.

Checked-in migration files are in `backend/prisma/migrations/`. During Docker startup, `npm run start:deploy` runs:

```text
prisma migrate deploy
prisma db seed
node dist/server.js
```

The commands run sequentially; if a migration or seed step fails, the API server does not start. For local schema development, use Prisma migrations from the `backend` directory with a development database and a valid `DATABASE_URL`:

```bash
npx prisma migrate dev --name describe_your_change
npx prisma generate
```

Do not use development migrations or database-reset commands against production data. Back up important data before applying schema changes.

## 11. File Upload and Onboarding Document Handling

- Employees upload documents through their own onboarding document endpoint using multipart form data with the field name `file`.
- PDF, JPEG, and PNG files are accepted. The backend enforces a 5 MB file-size limit, rejects empty files, and checks file signatures against the reported content type.
- The backend stores document metadata and review information in PostgreSQL. File contents are stored under `uploads/onboarding` in the backend container.
- Docker mounts that storage to the persistent `onboarding_uploads` named volume.
- Admin and HR can list documents for an onboarding record, download them, and approve or reject pending reviews with an optional note.
- Nginx allows request bodies up to 6 MB; the backend's per-file limit is 5 MB.

## 12. Useful Docker Commands

Run these from the repository root:

```bash
# Show service/container status
docker compose ps

# Follow logs for all services or one service
docker compose logs -f
docker compose logs -f backend
docker compose logs -f proxy

# Stop containers without removing persistent volumes
docker compose stop

# Start stopped containers
docker compose start

# Restart one service
docker compose restart backend

# Stop and remove containers and the Compose network (named volumes remain)
docker compose down
```

## 13. Resetting the Database

> **Warning:** `docker compose down -v` permanently deletes the Compose named volumes, including `postgres_data` (database records) and `onboarding_uploads` (uploaded documents). This data loss is destructive and cannot be undone without an independent backup.

Only when you intentionally want to erase both database data and uploaded files, run from the repository root:

```bash
docker compose down -v
docker compose up --build
```

If `SEED_ON_EMPTY_DATABASE=true` and all seed password variables are valid, the empty database is initialized with sample data at startup. To preserve records or uploaded documents, do **not** use the `-v` option.

## 14. Assumptions and Known Limitations

- This repository provides an HTTP deployment on port 80; HTTPS/TLS termination is not configured.
- The hostname `employee.stpl` is configured in the Nginx server block and must resolve to the host running Docker.
- Seed accounts and related attendance/onboarding records are sample data, not production employee data.
- The Prisma schema includes leave, exit, holiday, and audit-log models, but the current API and frontend do not provide complete leave or exit workflows.
- No email delivery or notification service is configured.
- Database and uploaded-file volumes are persistent across ordinary container restarts and `docker compose down`, but are removed by `docker compose down -v`.
- Backups, external monitoring, and production TLS configuration must be provided separately for a production deployment.

## 15. Security Considerations

- Never commit `.env` or paste secret values into source control. Use `.env.example` only as a template and replace every example value before running the stack.
- Use a unique, high-entropy `JWT_SECRET` of at least 32 characters and unique database and seed passwords. Protect the `.env` file and restrict access to it.
- Seed passwords are only used to initialize an empty database. The application stores password hashes, not plaintext passwords.
- Treat the one-time employee temporary password as a secret: share it securely and ensure the employee changes it at first login.
- API endpoints enforce authentication and roles on the server. Employees' self-service routes are scoped to their authenticated account.
- Uploaded documents may contain sensitive personal information. Restrict access to the Docker host and protect the `onboarding_uploads` volume and backups.
- The provided Nginx configuration does not enable HTTPS. Do not expose this HTTP-only setup to untrusted networks without a properly configured TLS-terminating layer.
- Review seed settings before production deployment. Enable `SEED_ON_EMPTY_DATABASE=true` only when intentionally initializing an empty database with sample accounts.
