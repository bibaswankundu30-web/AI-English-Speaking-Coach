# SpeakWell on Netlify
1. Get a free key: https://aistudio.google.com/apikey
2. Push these files to a GitHub repository, keeping the folders: `netlify.toml` at the top level, `public/index.html`, and `netlify/functions/coach.mjs`.
3. In Netlify: Add new project > Import an existing project > GitHub > pick the repository > Deploy.
4. Project configuration > Environment variables: add GEMINI_API_KEY.
5. Deploys > Trigger deploy (so the key takes effect).

Test locally: `npm install -g netlify-cli`, put GEMINI_API_KEY=your-key in a .env file, run `netlify dev`.
Never commit .env. Google may use free-tier messages to improve its products.
