# ChoiceBetween

Static comparison site for GitLab Pages. No dependencies, no framework.

## Put it on GitHub
1. Push this folder to the `main` branch of your repository.
2. In the repo go to Settings > Pages and set **Source: GitHub Actions**. The included workflow
   (`.github/workflows/pages.yml`) builds and publishes the site on every push.
   (GitLab works too: `.gitlab-ci.yml` is included.)

## Dashboard
Open `/admin/` on your site. Sign in with your GitHub token.
- Fields: title, topic, content (links, images, tables), feature image, FAQs, note, related articles on/off.
- Save draft keeps it in your browser. Publish to site commits it to the repository and the site rebuilds in 1-2 minutes.
- First time: **Repository settings** > pick GitHub, project `ChoiceBetween/ChoiceBetween`, branch `main`, and a token.
  GitHub token: Settings > Developer settings > Fine-grained tokens, only this repo, permission **Contents: Read and write**.

### Sign in
The dashboard (live and local) asks for your GitHub token once per tab. Saving and deleting need a token with write access to the repository. No password is stored in the code.

## Without the dashboard
Add a JSON file in `content/articles/` (copy the existing one), put images in `content/img/`, push.

## Preview locally
`node build.js` then open `public/index.html` (or `npx http-server public`).

## Change look
Colors and fonts are the variables at the top of `assets/style.css`.
