# Contributing

Thank you for helping. In this project, being right matters more than being fast.

## Good first contributions

- **Report a wrong or outdated claim** with the "Claim correction" issue form. Give the claim ID and a source (DOI or PMID).
- **Report a bug** with the "Bug report" form.
- **Ask a question or suggest an idea** in Discussions.

## Code contributions

Please open an issue before writing code, so the approach can be agreed first.

The author keeps the right to offer this work under other licences in future. Outside code contributions can therefore be merged only after the contributor signs a Contributor Licence Agreement (CLA), which will be linked here before the first outside pull request is accepted.

## Standards

- Every new claim goes in `claims.yaml` with its level: **P** (Lean proof), **V** (verified numerics), **T** (tests), **R** (reference with DOI or PMID) or **M** (stated assumption).
- A referenced fact or a model assumption is never presented as proved.
- What GitHub runs stays green: the claims (valid, their sources found, the README's table up to date), the licences, the site's addresses, and the build of the page. The tests do not run there: run them here, as below.
- Say what is new in `CHANGELOG.md`, under "Unreleased", in words a person who uses it understands.
- New dependencies must use a permissive licence (MIT, BSD, Apache-2.0, ISC or similar). GPL and AGPL dependencies can't be accepted.

## Working on this repository

- **Where to start:** [how it is put together](docs/how-it-is-put-together.md), and [adding a module](docs/adding-a-module.md), which follows a small one through every file.
- **Set up:** the libraries' folders beside this one and `npm ci` ([README, Run it locally](README.md#run-it-locally)). Until the libraries are on npm (22 Dec 2026), GitHub's own build of the page and its report of the npm licences cannot find them and fail.
- **While you work:** `npm run dev`, `npx tsc -p jsconfig.json`, and the unit test of what you change (`node --test tests/unit/share.test.mjs`).
- **Before a pull request:** `bash check.sh`, the whole list. It wants the packages, Rust's cargo (for the licence texts), the claims checker `ek` ([evidence-kernel](https://github.com/chethandvg/evidence-kernel)) and Playwright's three browsers (`npx playwright install`), and is long, most of it in the browsers ([how it is verified](docs/how-it-is-verified.md#running-the-checks)). One part in one browser is `npm run build`, then `node tests/browser/run.mjs chromium share`.
- **Rules of the code:** no word is written in the code ([Languages](docs/how-it-is-put-together.md#languages)); what differs between devices is in `src/device.js` alone, found by asking the browser and never by its name; every colour, size and time in a style sheet is a token of the design system; no document links to nothing (`node scripts/docs.mjs`).
