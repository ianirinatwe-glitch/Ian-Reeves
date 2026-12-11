# Publishing OMEGA Flight Suite

## Route A: Google AI Studio (easiest, works from a phone)
1. Open AI Studio, go to Build, tap the + (Add files) menu, choose **Import from GitHub**, pick this repo.
2. Settings, Secrets: add `GEMINI_API_KEY`. Optional: `REQUIRE_AUTH=true` so only signed-in users can call the AI.
3. Tap **Publish** (top right), choose a Cloud project, tap **Publish your app**, wait a few minutes, open the **App URL**.
4. To stop it: **Unpublish app**.

## Route B: GitHub to Cloud Run (uses the Dockerfile)
1. Cloud Console, Cloud Run, Create service, **Continuously deploy from a repository**, connect this GitHub repo, build type Dockerfile.
2. Set the variables `GEMINI_API_KEY` (as a secret), and optionally `REQUIRE_AUTH=true`.
3. Allow unauthenticated invocations to make it a public link, or leave authentication required to keep it private.

## Notes
- GitHub Pages cannot run this app (it has a server for the AI endpoints).
- The repo is public. Make it private in GitHub Settings, General, Danger Zone if you want the code hidden.
- CI (GitHub, Actions tab) runs tests, type-check and build on every push.
