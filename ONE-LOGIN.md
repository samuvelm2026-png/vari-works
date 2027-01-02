**Start with [SWITCH.md](SWITCH.md) and Setup-Switch.cmd for account and company switching.**

# Two accounts on localhost:5173

Use this once on the Windows computer that already has Samuvel on 5173 and Nila on 5174. This local transfer needs the existing databases. Running a new project in the download folder would start a different database.

1. Leave both existing Docker Compose applications running. Finish edits and sign out. Keep your usual database backup. Extract the entire ZIP in a separate folder. Do not replace your existing project, .env or volumes.
2. Open Add-Nila.cmd from this folder. It locates the original Compose API published on 8000 and the variworks-nila API on 8011. It copies the customer with its current password hash, company, billing, ledger, stock, file, support and notification records. The demo administrator, sign-in links, external identities and global admin history stay behind.
3. Sign in at http://localhost:5173/signin with the existing Samuvel credentials or studio@example.com and the current Nila password. Sign out before switching. After import use the original project for all future starts. In its original folder use docker compose up -d.

This is a one-time copy. The demo containers stop after success. Their volumes remain intact. Subsequent edits on 5173 are independent. The tool never overwrites an existing user. A repeated copy of the same account skips import. If the original sample GSTIN already exists, Nila gets a different synthetic GSTIN for local testing only. Do not submit sample data to a tax portal. Change the default demo password before any shared use.

If the tool cannot find the required containers or the expected schema, leave the two installations intact. Run docker ps and check the original Compose projects. The included source is the non-MCP dashboard version for reference, not a backup of your laptop's changes.

Validation used two disposable PostgreSQL databases and a test user with the original account email. Both logins worked on the same Vite site, the second import was skipped and cross-company requests were denied. Windows Docker invocation requires verification on the host machine.
