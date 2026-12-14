# ChoiceBetween

Static comparison site for GitLab Pages. No dependencies, no framework.

## Put it on GitHub
1. Push this folder to the `main` branch of your repository.
2. In the repo go to Settings > Pages and set **Source: GitHub Actions**. The included workflow
   (`.github/workflows/pages.yml`) builds and publishes the site on every push.
   (GitLab works too: `.gitlab-ci.yml` is included.)

## Dashboard
Open `/admin/` on your site. Sign in with the ID and password (see below).
- Fields: title, topic, content (links, images, tables), feature image, FAQs, note, related articles on/off.
- Save draft keeps it in your browser. Publish to site commits it to the repository and the site rebuilds in 1-2 minutes.
- First time: **Repository settings** > pick GitHub, project `ChoiceBetween/ChoiceBetween`, branch `main`, and a token.
  GitHub token: Settings > Developer settings > Fine-grained tokens, only this repo, permission **Contents: Read and write**.

### Change the login
`node scripts/set-login.js <id> <password>` then commit `admin/auth-config.js`.
This login only hides the dashboard screen from visitors. Real protection for publishing is the repository token.

## Without the dashboard
Add a JSON file in `content/articles/` (copy the existing one), put images in `content/img/`, push.

## Preview locally
`node build.js` then open `public/index.html` (or `npx http-server public`).

## Change look
Colors and fonts are the variables at the top of `assets/style.css`.
