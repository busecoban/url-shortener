// Friendly 404 page for unknown short links. It never echoes the requested
// slug, so nothing from the URL ends up in the HTML.
export const notFoundPage = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Link not found</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center;
      font-family: system-ui, sans-serif; background: #f6f6f4; color: #222; }
    main { text-align: center; padding: 2rem; }
    h1 { font-size: 1.5rem; margin: 0 0 0.5rem; }
    p { color: #555; }
    a { color: #2457d6; }
  </style>
</head>
<body>
  <main>
    <h1>This short link does not exist</h1>
    <p>Check the address for typos. Short links are case-sensitive.</p>
    <p><a href="/">Go to the home page</a></p>
  </main>
</body>
</html>`;
