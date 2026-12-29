# VariWorks password recovery

Keep your existing backend/.env and database configuration. No credentials are bundled.
Run commands from the extracted vari-works directory. The API container applies the new Alembic migration on startup. For a manual install run alembic upgrade head from backend before restarting the API and rebuilding the frontend.

## Real inbox
Set these in backend/.env with your provider's own values. Keep secrets out of Git.

    EMAIL_PROVIDER=smtp
    SMTP_HOST=your-smtp-host
    SMTP_PORT=587
    SMTP_TLS=starttls
    SMTP_FROM=your-approved-sender
    SMTP_USER=your-smtp-username
    SMTP_PASSWORD=your-smtp-password

Use ssl and port 465 if required by the provider. Run docker compose up --build -d.
Check the API logs and spam folder if messages do not arrive. An accepted request does not guarantee delivery. Unknown or inactive addresses receive no code.

## Local only
Run docker compose -f docker-compose.yml -f compose.mail-demo.yml up --build -d
Open http://localhost:5173/login and use a registered test account. Open http://localhost:8025 to read the captured code. This mode does not send to real inboxes. Never enable this overlay in production.

## Check the flow
Select Forgot password, confirm the email, and select Send code. Enter the latest six digits within 10 minutes. Resend is available after 60 seconds. Five incorrect guesses invalidate that code. After verification, enter the same new password twice within 10 minutes. Restart if you refresh the form. Sign in with the new password.
