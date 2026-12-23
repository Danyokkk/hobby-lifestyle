# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use **Security → Report a
vulnerability** on the GitHub repository to send a private report, with the steps to
reproduce it. We will reply there.

## What the app does to stay safe

- **Signing in** is handled by Better Auth: passkeys, Google, or email with a scrypt-hashed password. The session
  cookie is `HttpOnly`, `SameSite=Lax` and, on https, `Secure`. Sign-in, sign-up and password changes are limited to
  3 tries in 10 seconds per network address.
- **Someone else's Google sign-in never opens an account made with a password** (sign-up does not check the email
  address), so nobody can prepare an account in another person's name and wait for them.
- **Your account is yours:** Settings lists recent sign-ins, changes the password, signs out other devices, downloads
  everything, and deletes the account. Deleting asks for the password, or a sign-in from the last day, and removes
  every row that belongs to the person.
- **Other people see little:** the leaderboard shows a first name, an initial and XP. It can be turned off.
- **The browser is told** to always use https, and not to let other sites put the app in a frame.
- **The coach** can only propose changes to the signed-in person's own plan, and each one waits for Confirm. Every
  server action checks the session and its input again.
- **Admin** opens for the admin role, for listed addresses in a session opened with Google, or with `ADMIN_PASSWORD`.
- **Keys** live in the server's `.env` only. CI scans every push for secrets.

## Known limits

This is a student project, not an audited product. Things to know before you run it for other people:

- **No email check and no "forgot password".** Both need an email-sending service. Someone who forgets their password
  and has no passkey or connected Google account cannot get back in by themselves.
- **Google tokens are not encrypted in the database.** They can only manage the app's own calendar and read busy
  times, but anyone who can read the database can use them. `APP_SECRET` signs sessions; it does not protect these.
- **Limits on tries live in the server's memory.** They reset when the app restarts and are not shared between
  several server processes.
- **Scripts are not restricted by the content policy** (Next.js needs inline scripts). Text from people and from the
  AI is always shown as text, never as HTML.
- **Signing out other devices can take up to 5 minutes** to reach them: a session is trusted for that long between checks.
- **The coach's rules are strong, not perfect.** A determined person may still word something past them; what they can
  change is only their own plan.
