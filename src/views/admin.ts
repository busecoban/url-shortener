// The /admin page. It contains no link data: the script fetches everything
// from the token-protected API. The token lives only in sessionStorage
// (this tab, cleared when the tab closes), never in localStorage.
// All data from the API is written with textContent, never as HTML.
export function adminPage(nonce: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Admin · url-shortener</title>
  <style nonce="${nonce}">
    body { margin: 0; font-family: system-ui, sans-serif; background: #f6f6f4; color: #222; }
    main { max-width: 960px; margin: 0 auto; padding: 2rem 1rem; }
    h1 { font-size: 1.5rem; }
    h2 { font-size: 1.1rem; margin-top: 2rem; }
    form { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    input { padding: 0.5rem; border: 1px solid #bbb; border-radius: 6px; font: inherit; }
    input[name="url"] { flex: 1 1 320px; }
    input[name="token"] { flex: 1 1 320px; }
    button { padding: 0.5rem 1rem; border: 0; border-radius: 6px; background: #2457d6; color: #fff; font: inherit; cursor: pointer; }
    button.secondary { background: #e2e2de; color: #222; }
    .error { color: #b3261e; min-height: 1.5em; }
    .result { margin-top: 0.75rem; display: flex; gap: 0.5rem; align-items: center; }
    .top { display: flex; justify-content: space-between; align-items: center; }
    table { width: 100%; border-collapse: collapse; margin-top: 0.5rem; background: #fff; }
    th, td { text-align: left; padding: 0.5rem; border-bottom: 1px solid #e2e2de; vertical-align: top; }
    td.url { word-break: break-all; }
    td.clicks { text-align: right; }
    a { color: #2457d6; }
    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <main>
    <section id="login">
      <h1>Admin</h1>
      <form id="login-form">
        <input name="token" type="password" placeholder="Admin token" autocomplete="current-password" required>
        <button type="submit">Unlock</button>
      </form>
      <p class="error" id="login-error"></p>
    </section>

    <section id="panel" hidden>
      <div class="top">
        <h1>Admin</h1>
        <button type="button" class="secondary" id="lock">Lock</button>
      </div>

      <h2>New short link</h2>
      <form id="create-form">
        <input name="url" type="url" placeholder="https://example.com/a/long/url" required>
        <input name="slug" type="text" placeholder="custom slug (optional)" maxlength="32">
        <button type="submit">Create</button>
      </form>
      <p class="error" id="create-error"></p>
      <div class="result" id="result" hidden>
        <a id="result-link" target="_blank" rel="noopener noreferrer"></a>
        <button type="button" class="secondary" id="copy">Copy</button>
      </div>

      <h2>Links</h2>
      <p class="error" id="list-error"></p>
      <table>
        <thead><tr><th>Slug</th><th>Long URL</th><th>Created</th><th>Clicks</th></tr></thead>
        <tbody id="links"></tbody>
      </table>
    </section>
  </main>

  <script nonce="${nonce}">
    const TOKEN_KEY = "adminToken";
    const $ = (id) => document.getElementById(id);

    function showPanel(isUnlocked) {
      $("login").hidden = isUnlocked;
      $("panel").hidden = !isUnlocked;
    }

    function lock(message) {
      sessionStorage.removeItem(TOKEN_KEY);
      $("login-error").textContent = message || "";
      $("result").hidden = true;
      $("links").replaceChildren();
      showPanel(false);
    }

    // Calls the API with the token. A 401 means the token is wrong: lock again.
    async function api(path, options = {}) {
      const response = await fetch(path, {
        ...options,
        headers: {
          ...options.headers,
          Authorization: "Bearer " + sessionStorage.getItem(TOKEN_KEY),
        },
      });
      if (response.status === 401) {
        lock("Wrong token, please try again.");
        throw new Error("Unauthorized");
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || "Request failed (" + response.status + ")");
      }
      return body;
    }

    function cell(text, className) {
      const td = document.createElement("td");
      td.textContent = text;
      if (className) td.className = className;
      return td;
    }

    function linkCell(text, href, className) {
      const td = cell("", className);
      const a = document.createElement("a");
      a.href = href;
      a.textContent = text;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      td.append(a);
      return td;
    }

    async function loadLinks() {
      $("list-error").textContent = "";
      try {
        const { links } = await api("/api/links");
        $("links").replaceChildren(
          ...links.map((link) => {
            const tr = document.createElement("tr");
            tr.append(
              linkCell(link.slug, link.shortUrl),
              linkCell(link.url, link.url, "url"),
              cell(new Date(link.created_at).toLocaleString()),
              cell(String(link.clicks), "clicks"),
            );
            return tr;
          }),
        );
        return true;
      } catch (error) {
        if (error.message !== "Unauthorized") {
          // Before unlocking, the list is hidden: show the error on the login form.
          $($("panel").hidden ? "login-error" : "list-error").textContent = error.message;
        }
        return false;
      }
    }

    $("login-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = event.target.elements.token;
      sessionStorage.setItem(TOKEN_KEY, input.value.trim());
      input.value = "";
      $("login-error").textContent = "";
      if (await loadLinks()) {
        showPanel(true);
      } else {
        sessionStorage.removeItem(TOKEN_KEY);
      }
    });

    $("lock").addEventListener("click", () => lock());

    $("create-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.target;
      $("create-error").textContent = "";
      $("result").hidden = true;
      try {
        const link = await api("/api/links", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: form.elements.url.value, slug: form.elements.slug.value.trim() }),
        });
        $("result-link").href = link.shortUrl;
        $("result-link").textContent = link.shortUrl;
        $("copy").textContent = "Copy";
        $("result").hidden = false;
        form.reset();
        await loadLinks();
      } catch (error) {
        if (error.message !== "Unauthorized") $("create-error").textContent = error.message;
      }
    });

    $("copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("result-link").textContent);
        $("copy").textContent = "Copied";
      } catch {
        $("copy").textContent = "Copy failed";
      }
    });

    // A token from earlier in this tab: go straight to the panel.
    if (sessionStorage.getItem(TOKEN_KEY)) {
      loadLinks().then((ok) => showPanel(ok));
    }
  </script>
</body>
</html>`;
}
