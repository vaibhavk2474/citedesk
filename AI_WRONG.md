# Where AI got it wrong

## 1. A real quote that didn’t answer the question

AI helped write the first prompt for Gemini's cited answers. When asked for a salary, the app said it couldn't find the information but still attached a real résumé quote that had nothing to do with salary.

A live test with a synthetic résumé caught it. The test expected **Insufficient evidence**, but got a cited answer. The quote appeared in the PDF, so checking for an exact match wasn't enough to catch the problem.

We made **Insufficient evidence** an explicit result and added a salary question to the prompt as an example of when to abstain. We also kept the quote checks for any answer the model does return. The live rerun abstained on both unrelated questions.

## 2. The Supabase certificate was missing inside Docker

AI initially suggested rebuilding the image when the PostgreSQL connection failed in Docker. Rebuilding couldn't help because the backend expected to find `supabase-ca.crt` at runtime and the container couldn't see it.

The same connection worked with local Node. Comparing the two environments showed that the certificate was present on the host but missing from the Compose mounts.

We mounted the CA certificate read-only at the path the backend already used. The useful check was which files the running container could see.

## 3. The upload limit accepted one extra byte

AI set the Multer limit to 10 MiB plus one byte, assuming that a file at the configured limit would be rejected. That allowed a file just above the intended limit through.

An HTTP smoke test sent a file exactly one byte over 10 MiB, and the API accepted it. We set the limit to exactly 10 MiB. File-size checks should cover the exact limit and one byte above it.

## 4. The worker retried a missing PDF as a temporary error

The first recovery code treated every error from Supabase Storage's `exists()` call as temporary. That meant it didn't mark an interrupted upload as failed when the file never arrived.

A recovery test showed that the installed SDK could return `false` along with an error for a missing object. We handled that result explicitly and kept retries for temporary Storage failures. The test confirmed that a missing file was marked failed and an upload that had reached Storage was queued.
