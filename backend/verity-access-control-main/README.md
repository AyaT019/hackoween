# Verity Access Control

I fixed all three issues. Signed-in users can no longer read every profile, organization or verification rule.

- Profiles, including email addresses: a person now sees their own profile, people in their own organizations, and everyone only if they're an admin or supervisor.

- Organizations: people see their own organizations, the organizations on cases they can open, and the list of insurers so they can still start a new case. Admins and supervisors see all of them.

- Verification rules: only people who've been given a role can read them. The automatic case analysis isn't affected.

I didn't test the app with these new limits. To check, sign in as a bank reviewer and confirm the new-case form still lists insurers and that names show up on case pages.

Fixed: 3 issues

Remaining: 0 of the selected issues

Summary: The known security issues have been fixed. However, re-scan to review more in depth and find potentially more issues. The security agent finds the most common security issues but does not have the tools to perform advanced penetration testing.

what i want u to do is in the document that starts with VERITY

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c5c910ba-643a-493b-ad7c-253ccbceb962).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
