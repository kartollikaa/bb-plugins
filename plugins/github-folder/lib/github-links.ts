/** A login's GitHub page; GitHub Apps show as `app/<name>` or `<name>[bot]` and live under /apps. */
export function profileUrl(login: string): string {
  const app = /^app\/(.+)$/.exec(login) ?? /^(.+)\[bot\]$/.exec(login);
  return app ? `https://github.com/apps/${encodeURIComponent(app[1]!)}` : `https://github.com/${encodeURIComponent(login)}`;
}

export function labelSearchUrl(repo: string, label: string): string {
  return `https://github.com/${repo}/pulls?q=${encodeURIComponent(`is:pr is:open label:"${label.replaceAll('"', "")}"`)}`;
}
