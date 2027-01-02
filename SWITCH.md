# One sign-in for s73394911@gmail.com and Nila

The profile now has a visible **+ Add Account** button. This creates another company under your current login. Use Switch account for an existing company. No additional password is requested.

The local upgrade checks the active owner of the company called testing and the specified email before linking Nila. It does not remove any permissions previously granted to other users. Check existing access separately.

## Update an existing Windows Docker installation

1. Save work, sign out, and keep your normal backup. Leave the original VariWorks web and API containers running on 5173 and 8000. Only if the Nila account still lives on the separate demo, leave that project running on 5174 and 8011 for this one-time transfer.
2. Extract this entire ZIP in a separate folder. Run Setup-Switch.cmd inside vari-works. Do not run a new Compose project from the download folder. The helper finds the original Docker frontend bind mount, checks known versions, backs up replaced files in frontend/.before-switch-<time> and updates the UI. Custom edits that differ from both supported versions require a manual merge. The helper uses the original API to configure the existing database.
3. Open http://localhost:5173/signin and sign in as s73394911@gmail.com. Open the profile photo or initial. Under Switch account choose Nila Design Studio. Click the original company name to return. On desktop the current company name in the top bar also opens the switcher. No Nila password is required.
4. Only use the original Compose project for subsequent starts. The old demo volumes are retained when the helper stops the old demo after transfer.

## Access and data

The signed-in identity is unchanged. The local setup grants the existing s73394911@gmail.com login the accountant role for the known Nila sample company. It never grants the Nila login access to other companies. Existing owner access is preserved. The update refuses to elevate restricted roles or to grant access when the exact sample identity and company cannot be identified. It does not store a second password or copy private login tokens.

Active companies are listed from server-authorized memberships. Sales, bills, stock and reports use the selected company. Personal profile and permissions stay with the signed-in user. Company ownership, profile settings and the personal customer portal are not transferred. For additional companies use Manage companies or an authorized membership. The selected company stays active across a page refresh in the same tab. Save edits before switching.

If the old demo is not in the main database, the helper first uses Add-Nila.cmd to import the sample account once. It preserves existing edits in a previously imported account and does not synchronize later changes. If the demo was never created this upgrade has no source data to transfer. It does not contain your personal database.
