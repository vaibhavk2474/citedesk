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
