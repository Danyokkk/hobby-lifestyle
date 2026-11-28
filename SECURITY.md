# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use **Security → Report a
vulnerability** on the GitHub repository to send a private report, with the steps to
reproduce it. We will reply there.

## What the app does to stay safe

See the Security section of the [README](README.md#security): scrypt password hashes, hashed
session tokens, limits on wrong passwords, the Google OAuth `state` check, keys only in `.env`,
and fetching only public https addresses without following redirects.

## Known limits

This is a student project, not an audited product. Things to know before you run it for other
people:

- **The sign-in cookie is readable by the page's own scripts.** Reflex sets cookies from the
  browser, so the cookie cannot be `HttpOnly`. Nothing on the page shows another person's text as
  HTML, which keeps script injection out, but a browser extension with access to the page could
  read the cookie.
- **Limits on wrong passwords live in the server's memory.** They reset when the app restarts and
  are not shared between several server processes.
- **Run it behind https.** Set `PUBLIC_URL` to the https address, so the cookie is only sent
  over https.
- **No email check.** Sign-up does not confirm the email address, and there is no password
  reset by email. Google sign-in is the way to prove an email.
