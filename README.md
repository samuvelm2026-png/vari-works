# VariWorks | Local company switch

On the original Docker Desktop installation, open a terminal beside docker-compose.yml and run

    docker compose up --build -d

Use http://localhost:5173/signin with the existing s73394911@gmail.com credentials. Open Profile → Switch account → Nila Design Studio. Select testing to return. Add Account creates a separate empty company.

## What the source label means

- Imported from 5174 means the old variworks-nila_nila_data PostgreSQL 16 volume was found. The recovery job uses a temporary isolated copy and exports only the Nila demo company. It accepts one active studio@example.com demo owner and the original schema. It does not copy login credentials. Use 5173 for all subsequent edits. This is a one-time import, not continuous sync.
- Existing local data means Nila was already present under the expected demo owner in the main database.
- Sample data means the original volume was empty or missing and the supplied demo records are shown. These cannot recover your edits. If a prior sample exists when the actual volume becomes available, it stays in Manage companies. The switcher prioritizes the import. A duplicate sample GSTIN uses an alternate demo GSTIN on import.

Keep vari-works_vari_db_data and variworks-nila_nila_data. Never use down -v or prune volumes. Do not edit the old demo during import. If the old database is changing or damaged the recovery job can stop rather than silently substitute the sample. If the main database is missing but an old demo exists, restore the original main volume first. The archive contains no private database backup. Store volumes and the local snapshot privately.

The startup check requires the specified active S7 login and testing membership. It grants accountant membership in Nila, keeps existing permissions, and leaves other logins alone. A completely empty install with neither volume gets a separate sample login. Only for trusted local demo use. Do not expose to the internet.
