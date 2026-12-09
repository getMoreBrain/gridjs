# @gmb/gridjs

Grid.js 6.2.0 with a fix for the pipeline cache race (grid-js/gridjs#1458), published as `@gmb/gridjs`.

## Branches

| Branch | Based on | Holds |
|---|---|---|
| `master` | upstream `master` | Upstream only. Never commit here. |
| `fix/pipeline-stale-cache` | tag `6.2.0` | The fix and its tests, then the `@gmb/gridjs` rename. `@gmb/gridjs` is published from here. |
| `fix/pipeline-stale-cache-upstream` | upstream `master` | The fix and its tests only, for a pull request to grid-js/gridjs. |

The fix is the commit "Pipeline: keep changes made while process() runs (#1458)". Both fix branches carry it.

## Build and publish

The build scripts need a POSIX shell. On Windows, run them through Git Bash:

```sh
npm ci                                   # CYPRESS_INSTALL_BINARY=0 skips the Cypress download
(cd plugins/selection && npm ci)         # the selection plugin builds against this repo
npx jest                                 # all tests must pass
npm run build --script-shell="C:\Program Files\Git\bin\bash.exe"   # plain `npm run build` elsewhere
npm pack                                 # gmb-gridjs-<version>.tgz
```

Try the tarball in the app before publishing, then publish that same file:

```sh
npm publish gmb-gridjs-<version>.tgz     # publishConfig makes it public; npm asks for the 2FA code
git tag gmb-gridjs-v<version>
```

A version can only be unpublished within 72 hours, and its number can never be used again.

Versions follow upstream: 6.2.1 is 6.2.0 plus the fix. Keep a plain version number: a prerelease such as `6.2.1-gmb.1`
does not satisfy peer ranges like gridjs-angular's `gridjs: ^6.1.1`.

## Using it

```json
"gridjs": "npm:@gmb/gridjs@6.2.1"
```

The package installs into `node_modules/gridjs`, so imports, `gridjs/l10n`, the theme CSS path and packages that
depend on `gridjs` see no difference.

## Before the first push

`repository` in `package.json` still points to grid-js/gridjs. Point it at this fork once it exists on GitHub.
