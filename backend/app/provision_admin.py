"""Provision the designated workspace administrator from a trusted server terminal."""
import argparse
import asyncio
from getpass import getpass

from sqlalchemy import func, select

from app.core.database import AsyncSessionLocal
from app.core.security import hash_password, verify_password
from app.models.user import ADMIN_EMAIL, User


def choose_password():
    password = getpass("Choose an admin password: ")
    if len(password) < 8 or len(password.encode()) > 72 or password != getpass("Confirm password: "):
        raise SystemExit("Use matching passwords of at least 8 characters and at most 72 bytes.")
    return hash_password(password)


async def main(reset_password=False):
    async with AsyncSessionLocal.begin() as db:
        users = (await db.scalars(select(User).where(func.lower(User.email) == ADMIN_EMAIL))).all()
        if len(users) > 1:
            raise SystemExit("Resolve duplicate email records before provisioning.")
        if users:
            user = users[0]
            if not user.is_active:
                raise SystemExit("This account is disabled.")
            if reset_password:
                user.hashed_password = choose_password()
            elif not verify_password(getpass("Current VariWork password: "), user.hashed_password):
                raise SystemExit("Incorrect password. Account unchanged.")
            user.email = ADMIN_EMAIL
        else:
            user = User(email=ADMIN_EMAIL, hashed_password=choose_password())
            db.add(user)
        user.is_superuser = True
    print(f"Admin access is ready for {ADMIN_EMAIL}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset-password", action="store_true", help="Choose a new password from this server terminal")
    asyncio.run(main(parser.parse_args().reset_password))
