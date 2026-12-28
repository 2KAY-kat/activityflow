import { escapeHtml } from '../dom.js';

export function createCommitsFeature({ getTicket, getToken, getTeamId, toast }) {
  let currentView = null;

  async function open(ticketId) {
    const ticket = getTicket(ticketId);
    if (!ticket) {
      toast.show('Ticket not found', 'error');
      return;
    }

    if (!ticket.githubBranchName) {
      toast.show('This ticket does not have a GitHub branch assigned', 'error');
      return;
    }

    currentView = { type: 'ticket', ticketId };

    showCommitsPage(false);

    await loadTicket(ticketId);
  }

  async function openProject(teamId = getTeamId(), scope = 'project') {
    if (!getToken()) {
      toast.show('Sign in to view project commits', 'error');
      return;
    }
    if (!teamId) {
      toast.show('Select a GitHub-backed team to view project commits', 'error');
      return;
    }

    currentView = { type: 'project', teamId, scope };
    showCommitsPage(true);
    await loadProject(teamId, scope);
  }

  function showCommitsPage(isProjectView) {
    const dashboard = document.getElementById('dashboard');
    const commitsPage = document.getElementById('commitsPage');
    const controls = document.getElementById('projectCommitsControls');
    const scopeHelp = document.getElementById('commitsScopeHelp');
    if (dashboard) dashboard.style.display = 'none';
    if (commitsPage) commitsPage.style.display = 'flex';
    if (controls) controls.style.display = isProjectView ? 'flex' : 'none';
    if (scopeHelp) scopeHelp.style.display = isProjectView ? 'block' : 'none';
  }

  function navigateToDashboard() {
    currentView = null;
    const dashboard = document.getElementById('dashboard');
    const commitsPage = document.getElementById('commitsPage');
    if (dashboard) dashboard.style.display = 'flex';
    if (commitsPage) commitsPage.style.display = 'none';
  }

  async function loadTicket(ticketId) {
    const ticket = getTicket(ticketId);
    if (!ticket) return;

    prepareLoading();
    const loadingEl = document.getElementById('commitsLoading');
    const errorEl = document.getElementById('commitsError');
    const timelineEl = document.getElementById('commitsTimeline');
    const emptyEl = document.getElementById('commitsEmpty');

    try {
      const token = getToken();
      const response = await fetch(`/api/github/tickets/${ticketId}/commits`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Failed to fetch commits (${response.status})`);
      }

      const titleEl = document.getElementById('commitsPageTitle');
      const branchEl = document.getElementById('commitsBranch')?.querySelector('span');
      const repoEl = document.getElementById('commitsRepo')?.querySelector('span');

      if (titleEl) titleEl.textContent = `Commits for "${ticket.title}"`;
      if (branchEl) branchEl.textContent = ticket.githubBranchName;
      if (repoEl) repoEl.textContent = data.repository;
      setDescription('Ticket branch history from the connected repository.');
      showCount(data.commits?.length || 0);

      if (!data.commits || data.commits.length === 0) {
        if (loadingEl) loadingEl.style.display = 'none';
        if (emptyEl) emptyEl.style.display = 'flex';
        return;
      }

      render(data.commits);
    } catch (error) {
      console.error('Failed to load commits:', error);
      if (loadingEl) loadingEl.style.display = 'none';
      if (errorEl) {
        errorEl.style.display = 'flex';
        errorEl.innerHTML =
          `<i class="fa-solid fa-exclamation-circle"></i><div>${escapeHtml(error.message)}</div>`;
      }
    }
  }

  async function loadProject(teamId, scope) {
    prepareLoading();

    try {
      const token = getToken();
      const response = await fetch(
        `/api/github/teams/${encodeURIComponent(teamId)}/commits?scope=${encodeURIComponent(scope)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Failed to fetch commits (${response.status})`);
      }

      const titleEl = document.getElementById('commitsPageTitle');
      const branchEl = document.getElementById('commitsBranch')?.querySelector('span');
      const repoEl = document.getElementById('commitsRepo')?.querySelector('span');
      if (titleEl) titleEl.textContent = scope === 'mine' ? 'My Project Commits' : 'Project Commits';
      if (branchEl) branchEl.textContent = data.branch || 'Default branch';
      if (repoEl) repoEl.textContent = data.repository;
      setDescription(
        scope === 'mine'
          ? 'Your commits on the project default branch.'
          : 'Recent commits on the project default branch.'
      );
      showCount(data.commits?.length || 0);
      setActiveScope(scope);

      if (!data.commits?.length) {
        hideLoading();
        const emptyEl = document.getElementById('commitsEmpty');
        if (emptyEl) {
          emptyEl.querySelector('p').textContent =
            scope === 'mine'
              ? 'No commits found for your GitHub account on this branch'
              : 'No commits found on this branch';
          emptyEl.style.display = 'flex';
        }
        return;
      }

      render(data.commits);
    } catch (error) {
      showError(error);
    }
  }

  function prepareLoading() {
    const loadingEl = document.getElementById('commitsLoading');
    const errorEl = document.getElementById('commitsError');
    const timelineEl = document.getElementById('commitsTimeline');
    const emptyEl = document.getElementById('commitsEmpty');
    const countEl = document.getElementById('commitsCount');
    if (loadingEl) loadingEl.style.display = 'flex';
    if (errorEl) errorEl.style.display = 'none';
    if (timelineEl) timelineEl.innerHTML = '';
    if (emptyEl) emptyEl.style.display = 'none';
    if (countEl) countEl.style.display = 'none';
  }

  function setDescription(description) {
    const descriptionEl = document.getElementById('commitsPageDescription');
    if (descriptionEl) descriptionEl.textContent = description;
  }

  function showCount(count) {
    const countEl = document.getElementById('commitsCount');
    if (!countEl) return;
    countEl.textContent = `${count} ${count === 1 ? 'commit' : 'commits'} loaded`;
    countEl.style.display = 'inline-flex';
  }

  function hideLoading() {
    const loadingEl = document.getElementById('commitsLoading');
    if (loadingEl) loadingEl.style.display = 'none';
  }

  function showError(error) {
    console.error('Failed to load commits:', error);
    hideLoading();
    const errorEl = document.getElementById('commitsError');
    if (errorEl) {
      errorEl.style.display = 'flex';
      errorEl.innerHTML =
        `<i class="fa-solid fa-exclamation-circle"></i><div>${escapeHtml(error.message || 'Failed to load commits')}</div>`;
    }
  }

  function setActiveScope(scope) {
    const projectButton = document.getElementById('projectCommitsButton');
    const mineButton = document.getElementById('myCommitsButton');
    projectButton?.classList.toggle('active', scope === 'project');
    mineButton?.classList.toggle('active', scope === 'mine');
    projectButton?.setAttribute('aria-pressed', String(scope === 'project'));
    mineButton?.setAttribute('aria-pressed', String(scope === 'mine'));
  }

  async function showProjectScope(scope) {
    if (currentView?.type !== 'project') {
      await openProject(getTeamId(), scope);
      return;
    }
    currentView.scope = scope;
    await loadProject(currentView.teamId, scope);
  }

  function render(commits) {
    const timelineEl = document.getElementById('commitsTimeline');
    const loadingEl = document.getElementById('commitsLoading');
    const emptyEl = document.getElementById('commitsEmpty');

    if (!timelineEl) return;

    timelineEl.innerHTML = commits.map((commit, index) => {
      const date = new Date(commit.date);
      const displayDate = Number.isNaN(date.getTime())
        ? 'Unknown date'
        : date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });

      const authorInitials = escapeHtml((commit.author || 'Unknown').substring(0, 2).toUpperCase());
      const authorAvatar = commit.avatarUrl
        ? `<img src="${escapeHtml(commit.avatarUrl)}" alt="${escapeHtml(commit.author)}" class="commit-avatar">`
        : `<div class="assignee-avatar" style="width: 28px; height: 28px; font-size: 0.75rem;">${authorInitials}</div>`;

      return `
        <article class="commit-item">
          <div class="commit-dot" aria-hidden="true">${index + 1}</div>
          <div class="commit-content">
            <div class="commit-message">${escapeHtml(commit.message)}</div>
            <div class="commit-details">
              <div class="commit-author">
                ${authorAvatar}
                <span class="commit-author-name">${escapeHtml(commit.author)}</span>
              </div>
              <span class="commit-sha" title="${escapeHtml(commit.sha)}">${escapeHtml(commit.shortSha)}</span>
              <time class="commit-date" datetime="${escapeHtml(commit.date)}">${escapeHtml(displayDate)}</time>
            </div>
            ${commit.htmlUrl
              ? `<a href="${escapeHtml(commit.htmlUrl)}" target="_blank" rel="noopener" class="commit-link"><i class="fa-solid fa-arrow-up-right-from-square"></i> View on GitHub</a>`
              : ''}
          </div>
        </article>
      `;
    }).join('');

    if (loadingEl) loadingEl.style.display = 'none';
    if (emptyEl) emptyEl.style.display = 'none';
  }

  function refresh() {
    if (currentView?.type === 'ticket') {
      loadTicket(currentView.ticketId);
    } else if (currentView?.type === 'project') {
      loadProject(currentView.teamId, currentView.scope);
    }
  }

  return { open, openProject, showProjectScope, navigateToDashboard, refresh };
}
