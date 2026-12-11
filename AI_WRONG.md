# AI corrections

## Step 1 verification

- Mistake. The initial Docker Desktop startup command passed `35s` to `--timeout`.
- Detection. The installed Docker CLI rejected the value because it expects an integer.
- Fix. Retried with `docker desktop start --timeout 35`. The CLI accepted the value and reported a separate Docker Desktop startup failure.
- Prevention. Check the installed CLI's help for flag syntax before adding options to verification commands.

## Server lifecycle refactor

- Mistake. The first config draft treated dotenv's declared error codes as including Node's file-system codes.
- Detection. The strict TypeScript build rejected the comparison with `ENOENT`.
- Fix. The config loader now reads the returned error as a Node error, treats a missing optional `.env` as valid, and fails on other read errors.
- Prevention. Check both the installed package types and its runtime behavior at configuration boundaries.

## Supabase certificate in Compose

- Mistake. The early Docker troubleshooting focused on rebuilding the image while the certificate lived next to `.env` on the host.
- Detection. Local Node could read the certificate, but the Dockerfile copied only source and build files and Compose mounted only the source directory.
- Fix. Compose mounts the same CA filename inside the container and disables automatic creation of a directory if the certificate is missing.
- Prevention. Check every path used by runtime configuration against the container working directory and mounts.

## PDF upload size boundary

- Mistake. The first route configured Multer to allow one extra byte because I assumed reaching the limit caused a rejection.
- Detection. The HTTP smoke check sent a file one byte over 10 MiB and got HTTP 200.
- Fix. Set Multer's limit to exactly 10 MiB.
- Prevention. Test both the exact limit and one byte over it when changing upload limits.

## Supabase Storage configuration errors

- Mistake. The first upload flow returned the same message for a public bucket and a failed bucket lookup. The setup guide also left the distinction between the project API and the S3 endpoint implicit.
- Detection. A private bucket still failed. A sanitized live check found the S3 endpoint in the configuration and confirmed that the project API rejected the S3-style key.
- Fix. Validate the project URL and key format before contacting Storage, and report authentication, missing bucket, and public bucket errors separately.
- Prevention. Test configuration and provider error responses as well as successful uploads.

## Upload environment example

- Mistake. I appended the Storage settings to an environment example that lacked a trailing newline. That joined the JWT placeholder and the project URL setting on one line.
- Detection. I inspected the example before adding the embedding configuration and found the combined line.
- Fix. Put each environment variable on its own line and add a blank `OPENAI_API_KEY=` placeholder.
- Prevention. Verify the completed sample with dotenv after changing environment settings.

## Indexing transaction test

- Mistake. The first local PostgreSQL test adapter used its affected-row count for a SELECT.
- Detection. The upload test reported that the owned document could not be indexed even though the SELECT had returned it.
- Fix. Map the returned rows to the row count the application receives from node-postgres. The rerun saved the expected vectors and rolled back a failed second insert batch.
- Prevention. Match the production driver's result shape when substituting a database client in tests.

## OpenAI embedding credit failure

- Mistake. The upload handler hid the cause of an exhausted API credit balance behind a generic embedding failure.
- Detection. A short synthetic request reproduced the failure and returned OpenAI's `credit_balance_exhausted` code.
- Fix. Return a specific, sanitized credit error while retaining the same failed-document handling.
- Prevention. Include provider billing failures in the upload error checks.

## Transformers.js TypeScript declarations

- Mistake. The initial integration assumed that the published Transformers.js declarations would pass the backend's existing NodeNext type check. The environment object's provider setting also widened from a union to a string.
- Detection. The strict build reported declaration errors inside the dependencies and rejected lookup of the configured provider.
- Fix. Keep the provider setting as a literal union and skip checking third-party declaration files while retaining strict checks for backend source.
- Prevention. Run the repository build as soon as a new SDK is added, then verify its runtime path separately.

## Tailwind directives in the layout styles

- Mistake. I added Tailwind's `@theme` and `@apply` directives before configuring Biome to parse them.
- Detection. The Next.js build accepted the stylesheet, but `npm run lint` flagged both directives.
- Fix. Enable `css.parser.tailwindDirectives` in `frontend/biome.json`.
- Prevention. Run both the build and the linter when adding framework-specific syntax.

## Upload API error response

- Mistake. The initial frontend error parser treated a checked property on an unknown JSON object as a string after assigning the object to another variable.
- Detection. The production TypeScript build rejected the argument passed to `ApiError`.
- Fix. Narrow each field at the point where it is used and keep fallback messages for incomplete responses.

## Synthesized answers with citations

- Mistake. The first answer prompt let Gemini attach a real but irrelevant résumé quote to a statement that salary information was missing.
- Detection. A live test with synthetic résumé text expected insufficient evidence and received a cited answer.
- Fix. Define an explicit insufficient-evidence status, show a salary question as an example, and accept only answered responses with verified quotes. The live rerun abstained on both unrelated questions.
- Prevention. Exercise answerable and unanswerable questions whenever the generation prompt changes. Exact quote matching alone cannot establish relevance.

## Browser session lock

- Mistake. The first refresh wrapper returned the Web Locks request directly. Its TypeScript declaration inferred a nested promise for an asynchronous callback.
- Detection. The Next.js production build rejected the wrapper even though the linter passed.
- Fix. Await the lock request in the async wrapper. The production build passed, and a two-tab browser test confirmed both tabs could refresh and recover after access expiry.

## Interrupted upload recovery

- Mistake. The first recovery code treated every error returned by Supabase Storage's `exists()` call as a temporary failure.
- Detection. The installed SDK returns both false and an error for a missing object.
- Fix. Recognize the SDK's missing-object results and keep retrying other Storage failures. The recovery test marked a missing upload failed and queued an upload whose response was interrupted after Storage saved it.
