export const REPO_URL = "https://github.com/busecoban/url-shortener";
const REPO_LABEL = "github.com/busecoban/url-shortener";
export const DEMO_SLUG = "demo";

// Public landing page: what the project is, how it is built, where the code is.
export const landingPage = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>url-shortener</title>
  <meta name="description" content="A personal URL shortener on Cloudflare Workers and D1.">
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center;
      font-family: system-ui, sans-serif; background: #f6f6f4; color: #222; }
    main { max-width: 640px; padding: 2rem 1.25rem; line-height: 1.6; }
    h1 { font-size: 1.75rem; margin: 0 0 0.5rem; }
    h2 { font-size: 1.1rem; margin-top: 2rem; }
    p, li { color: #444; }
    a { color: #2457d6; }
    code { background: #e9e9e5; padding: 0.1rem 0.35rem; border-radius: 4px; }
  </style>
</head>
<body>
  <main>
    <h1>url-shortener</h1>
    <p>A personal URL shortener: short, memorable links that anyone can open.
      Only the admin can create them.</p>
    <p>Try the demo link: <a href="/${DEMO_SLUG}"><code>/${DEMO_SLUG}</code></a> (it opens the source code).</p>

    <h2>How it is built</h2>
    <ul>
      <li><strong>TypeScript</strong> with <strong>Hono</strong>, a small router built for the edge</li>
      <li><strong>Cloudflare Workers</strong>: redirects are answered close to the visitor</li>
      <li><strong>Cloudflare D1</strong> (SQLite) stores the links and click counts, with no personal data</li>
      <li><strong>Vitest</strong> runs the tests inside the real Workers runtime</li>
    </ul>

    <h2>Source code</h2>
    <p><a href="${REPO_URL}" rel="noopener noreferrer">${REPO_LABEL}</a></p>
  </main>
</body>
</html>`;
