// Only reachable after the Worker verifies the author's Access identity.
export function setup(root, install, api) {
  root.innerHTML = `<section><h1>Connect your blog</h1>
  <p>Use the <b>msdrigg</b> account. Install the private GitHub App on <b>Only select repositories</b> and choose <b>scottdriggers-web</b>.</p>
  <p>The editor needs permission to read and write repository contents. Draft commits are public on GitHub.</p>
  <form method="post"><input type="hidden" name="manifest"><button class="primary">${install ? "Install GitHub App" : "Create GitHub App"} ↗</button></form>
  <p role="alert"></p></section>`;
  const form = root.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (install) {
      location.assign(install);
      return;
    }
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const { state } = await api("register", { method: "POST" });
      form.action =
        "https://github.com/settings/apps/new?state=" +
        encodeURIComponent(state);
      form.elements.manifest.value = JSON.stringify({
        name: "Scott Driggers Blog Editor",
        url: location.origin,
        redirect_url: location.origin + "/api/callback",
        setup_url: location.origin + "/",
        public: false,
        hook_attributes: {
          active: false,
          url: location.origin + "/api/webhook",
        },
        default_permissions: { contents: "write" },
        default_events: [],
      });
      form.submit();
    } catch (e) {
      root.querySelector("[role=alert]").textContent = e.message;
      button.disabled = false;
    }
  };
}
