/**
 * Builds the DAVx5 setup link. DAVx5 rewrites `davx5://` to `https://` and opens its login
 * screen with the URL, the username and the password filled in.
 *
 * The link holds the device password. Render it only on the one-time reveal step.
 */
function buildDavx5Link(options: {
  password: string;
  serverUrl: string;
  username: string;
}): string {
  const url = new URL(options.serverUrl);
  const user = encodeURIComponent(options.username);
  const password = encodeURIComponent(options.password);
  return `davx5://${user}:${password}@${url.host}${url.pathname}`;
}

export { buildDavx5Link };
