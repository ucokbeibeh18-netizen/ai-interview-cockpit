# VOX // COCKPIT

AI Interview Copilot & Speaking Trainer — Stage 1 foundation, built with React, Vite, Tailwind CSS, and lucide-react.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`.

## Stage 1

- Knowledge Vault with local candidate memory and configurable OpenAI-compatible API endpoint.
- Non-streaming API connection check and OpenAI-compatible streaming helper.
- Live HUD with tab-audio visualization, speech transcription, silence trigger, and a hybrid streaming teleprompter.
- Arena Trainer with interviewer personas, voice questions, speech-to-text answers, instant scoring, and a spoken B1/B2 upgrade.
- GitHub Pages deployment workflow in `.github/workflows/deploy.yml`.

API settings are stored as `apiConfig` and candidate memory as `knowledgeBase` in browser `localStorage`. Configure the Base URL, Model ID, and API key in the Neural Link panel before testing the connection. The optional CORS proxy accepts a URL prefix, or a template containing `{url}`; credentials are sent from the browser to the configured endpoint.

For GitHub Pages, ensure the repository is configured to deploy using GitHub Actions.