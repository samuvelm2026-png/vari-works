#!/usr/bin/env bash
# One-time setup: creates .env files with a generated JWT secret.
# Safe to re-run -- it will not overwrite existing .env files.
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -f "$ROOT_DIR/backend/.env" ]; then
  cp "$ROOT_DIR/backend/.env.example" "$ROOT_DIR/backend/.env"
  JWT_SECRET=$(python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null || openssl rand -hex 32)
  # portable in-place sed for macOS/Linux
  sed -i.bak "s|JWT_SECRET_KEY=.*|JWT_SECRET_KEY=$JWT_SECRET|" "$ROOT_DIR/backend/.env" && rm -f "$ROOT_DIR/backend/.env.bak"
  sed -i.bak "s|STORAGE_BACKEND=s3|STORAGE_BACKEND=local|" "$ROOT_DIR/backend/.env" && rm -f "$ROOT_DIR/backend/.env.bak"
  echo "Created backend/.env with a generated JWT_SECRET_KEY."
else
  echo "backend/.env already exists, leaving it alone."
fi

if [ ! -f "$ROOT_DIR/frontend/.env" ]; then
  cp "$ROOT_DIR/frontend/.env.example" "$ROOT_DIR/frontend/.env"
  echo "Created frontend/.env."
else
  echo "frontend/.env already exists, leaving it alone."
fi

echo ""
echo "Setup complete. Next:"
echo "  docker compose up --build"
echo ""
echo "Then open:"
echo "  Frontend:  http://localhost:5173"
echo "  API docs:  http://localhost:8000/api/docs"
