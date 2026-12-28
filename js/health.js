export async function checkSystemHealth() {
  const footerStatus = document.getElementById('footerHealth');
  if (!footerStatus) return;

  let health = null;
  try {
    const response = await fetch('/api/health');
    health = await response.json().catch(() => null);
  } catch (_error) {
    health = null;
  }

  const text = footerStatus.querySelector('.status-text');
  const legacyDatabaseStatus = typeof health?.database === 'string' ? health.database : null;
  const databaseStatus = health?.database?.status || legacyDatabaseStatus || 'disconnected';
  const hasGitHubPayload = Boolean(health && typeof health.github === 'object');
  const githubEnabled = hasGitHubPayload ? Boolean(health?.github?.enabled) : false;
  const githubStatus = hasGitHubPayload ? (health?.github?.status || 'error') : 'not_configured';

  const computedStatus = databaseStatus !== 'connected'
    ? 'error'
    : (!githubEnabled || githubStatus !== 'connected')
      ? 'degraded'
      : 'ok';
  const status = health?.status === 'error' ? 'error' : computedStatus;

  if (status === 'ok') {
    footerStatus.className = 'status-indicator online';
    if (text) text.textContent = 'System OK';
  } else if (status === 'degraded') {
    footerStatus.className = 'status-indicator degraded';
    if (text) text.textContent = 'System Degraded';
  } else {
    footerStatus.className = 'status-indicator offline';
    if (text) text.textContent = 'System Offline';
  }

  const githubLabel = !hasGitHubPayload
    ? 'GitHub health check unavailable'
    : !githubEnabled
      ? 'GitHub not configured'
      : githubStatus === 'connected'
        ? 'GitHub connected'
        : health?.github?.message || 'GitHub connection issue';

  footerStatus.title = `System Status: Database ${databaseStatus} | ${githubLabel}`;
}
