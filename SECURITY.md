# Security policy

This policy covers the packages this repository publishes to npm: the `@focus-reactive/payload-plugin-*` plugins and `create-ideal-cms`.
The apps under `apps/` are examples and sandboxes; they are never released and are not supported deployments.

## Supported versions

Each package is supported on its current major version, counted from the first release that includes the security hardening of this repository.
Security fixes ship as a patch or minor release of that major.
Earlier majors are deprecated and receive no fixes, so upgrade to the current major to get them.
For a package still on `0.x`, its latest minor release is the supported line.

You can see the current version of a package on npm or in its `package.json` on the `main` branch.

## Reporting a vulnerability

Please do not open a public issue, discussion or pull request for a vulnerability.

Report it privately through GitHub private vulnerability reporting:

1. Open the [Security tab](https://github.com/focusreactive/payload-plugins/security) of this repository.
2. Select "Report a vulnerability".
3. Fill in the form and submit it.

Only the maintainers can see the report, and the conversation about it stays private until an advisory is published.

## What to include

- The package name and the exact version you tested.
- The Payload, Next.js and Node.js versions, and the database adapter.
- The plugin options and the part of the Payload config that matter for the issue.
- What an attacker needs: anonymous access, a logged-in user with a given role, an admin, or access to the server.
- Steps to reproduce, ideally as a minimal config or a failing test.
- What happens and what you expected to happen.
- The impact as you see it, for example data read or changed without permission, or code run in the admin.
- Whether you know of a workaround.

## What to expect

- We confirm that we received the report and follow up in the advisory thread.
- We tell you whether we accept the issue and how we assess its severity, and we keep you updated while we work on a fix.
- We publish the fix as a new release and a GitHub security advisory that names the affected and fixed versions.
- We credit you in the advisory unless you ask us not to.
- Please give us a reasonable time to release a fix before you disclose the issue publicly, and coordinate the date with us in the report.
