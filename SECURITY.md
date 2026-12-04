# Security policy

Belajar is a static site with no accounts and no server code, so the surface is small. Thanks for looking anyway.

## Reporting a vulnerability

Please don't open a public issue. Report it privately through GitHub: go to the [Security tab](https://github.com/zakiego/belajar/security/advisories/new) and choose "Report a vulnerability". Only the maintainer sees the report.

Include what you found, how to reproduce it, and what an attacker could do with it. A proof of concept helps but isn't required. Add the page URL and the browser you used.

You'll get a reply within 7 days. Once a fix ships, the advisory is published with credit to you, unless you'd rather stay anonymous.

## Supported versions

Belajar has no versioned releases. The site at [belajar.zakiego.com](https://belajar.zakiego.com), built from the latest commit on `main`, is the only supported version.

## Scope

In scope:

- Script injection on a real page of the site, through a lesson input, a URL or anything else
- A lesson demo that sends what you type anywhere outside your browser
- A vulnerable dependency that ships in the built site

Out of scope:

- The attacks the lessons simulate on purpose, like the SQL injection, XSS, CSRF and SSRF demos. They run against fake data inside the page.
- Missing headers or best practices with no working attack behind them.
- Denial of service against Cloudflare's hosting.
