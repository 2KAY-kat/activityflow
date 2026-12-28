import express, { Response } from 'express';
import prisma from './prisma';
import { AuthRequest, authenticate } from './middleware/auth';
import { getGitHubAppConfig, getGitHubAppInstallUrl, createInstallationAccessToken, githubRequest, githubRequestAllPages } from './utils/github-app';
import { syncGitHubCollaborators, syncGitHubInstallationsAndRepositories } from './utils/github-sync';

const router = express.Router();

function assertGitHubConfigured() {
  try {
    getGitHubAppConfig();
    return true;
  } catch {
    return false;
  }
}

router.get(['/status', '/api/github/status'], authenticate, async (_req: AuthRequest, res: Response) => {
  res.json({ configured: assertGitHubConfigured() });
});

router.get(['/install-url', '/api/github/install-url'], authenticate, async (_req: AuthRequest, res: Response) => {
  if (!assertGitHubConfigured()) {
    return res.status(503).json({ error: 'GitHub integration is not configured on the server' });
  }

  try {
    res.json({ installUrl: getGitHubAppInstallUrl() });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to generate GitHub install URL' });
  }
});

router.get(['/installations', '/api/github/installations'], authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const installations = await prisma.gitHubInstallation.findMany({
      where: { createdByUserId: req.userId! },
      orderBy: [{ updatedAt: 'desc' }],
      include: {
        _count: {
          select: { repositories: true },
        },
      },
    });

    res.json(installations);
  } catch (error) {
    console.error('Fetch GitHub installations error:', error);
    res.status(500).json({ error: 'Failed to fetch GitHub installations' });
  }
});

router.post(['/installations/sync', '/api/github/installations/sync'], authenticate, async (req: AuthRequest, res: Response) => {
  if (!assertGitHubConfigured()) {
    return res.status(503).json({ error: 'GitHub integration is not configured on the server' });
  }

  try {
    const installationIdInput = req.body?.installationId;
    const installationId =
      typeof installationIdInput === 'number'
        ? installationIdInput
        : typeof installationIdInput === 'string' && installationIdInput.length > 0
          ? parseInt(installationIdInput, 10)
          : undefined;

    if (installationIdInput !== undefined && Number.isNaN(installationId)) {
      return res.status(400).json({ error: 'Invalid installation ID' });
    }

    const repositories = await syncGitHubInstallationsAndRepositories(req.userId!, { installationId });
    const installations = await prisma.gitHubInstallation.findMany({
      where: { createdByUserId: req.userId! },
      select: { id: true, accountLogin: true, accountType: true },
      orderBy: [{ updatedAt: 'desc' }],
    });

    if (installations.length === 0) {
      return res.status(409).json({
        error: 'No GitHub App installations were found. Install the GitHub App on at least one account or repository first.',
        installUrl: getGitHubAppInstallUrl(),
      });
    }

    res.json({
      message: 'GitHub installations synced',
      installationCount: installations.length,
      repositoryCount: repositories.length,
      installations,
    });
  } catch (error: any) {
    console.error('Sync GitHub installations error:', error);
    res.status(500).json({ error: error.message || 'Failed to sync GitHub installations' });
  }
});

router.get(['/repositories', '/api/github/repositories'], authenticate, async (req: AuthRequest, res: Response) => {
  const installationIdParam = req.query.installationId;
  const installationId =
    typeof installationIdParam === 'string' && installationIdParam.length > 0
      ? parseInt(installationIdParam, 10)
      : undefined;

  if (installationIdParam !== undefined && Number.isNaN(installationId)) {
    return res.status(400).json({ error: 'Invalid installation ID' });
  }

  try {
    const repositories = await prisma.gitHubRepository.findMany({
      where: {
        ...(installationId ? { installationId } : {}),
        isActive: true,
        installation: {
          createdByUserId: req.userId!,
        },
      },
      orderBy: [{ fullName: 'asc' }],
      include: {
        installation: {
          select: {
            id: true,
            accountLogin: true,
            accountType: true,
            createdByUserId: true,
          },
        },
        _count: {
          select: {
            collaborators: true,
            teams: true,
          },
        },
      },
    });

    res.json(repositories);
  } catch (error) {
    console.error('Fetch GitHub repositories error:', error);
    res.status(500).json({ error: 'Failed to fetch GitHub repositories' });
  }
});

router.post(
  ['/repositories/:id/sync-collaborators', '/api/github/repositories/:id/sync-collaborators'],
  authenticate,
  async (req: AuthRequest, res: Response) => {
    if (!assertGitHubConfigured()) {
      return res.status(503).json({ error: 'GitHub integration is not configured on the server' });
    }

    const idParam = req.params.id;
    const repositoryId = parseInt(typeof idParam === 'string' ? idParam : idParam[0], 10);

    if (Number.isNaN(repositoryId)) {
      return res.status(400).json({ error: 'Invalid repository ID' });
    }

    try {
      const repository = await prisma.gitHubRepository.findFirst({
        where: {
          id: repositoryId,
          installation: {
            createdByUserId: req.userId!,
          },
        },
      });

      if (!repository) {
        return res.status(404).json({ error: 'Repository not found' });
      }

      const collaborators = await syncGitHubCollaborators(repositoryId);
      res.json({ message: 'Collaborators synced', collaboratorCount: collaborators.length, collaborators });
    } catch (error: any) {
      console.error('Sync GitHub collaborators error:', error);
      res.status(500).json({ error: error.message || 'Failed to sync GitHub collaborators' });
    }
  }
);

router.get(
  ['/repositories/:id/collaborators', '/api/github/repositories/:id/collaborators'],
  authenticate,
  async (req: AuthRequest, res: Response) => {
    const idParam = req.params.id;
    const repositoryId = parseInt(typeof idParam === 'string' ? idParam : idParam[0], 10);

    if (Number.isNaN(repositoryId)) {
      return res.status(400).json({ error: 'Invalid repository ID' });
    }

    try {
      const collaborators = await prisma.repoCollaborator.findMany({
        where: {
          repositoryId,
          isActive: true,
          repository: {
            installation: {
              createdByUserId: req.userId!,
            },
          },
        },
        orderBy: [{ login: 'asc' }],
      });

      res.json(collaborators);
    } catch (error) {
      console.error('Fetch GitHub collaborators error:', error);
      res.status(500).json({ error: 'Failed to fetch GitHub collaborators' });
    }
  }
);

router.get(
  ['/teams/:teamId/commits', '/api/github/teams/:teamId/commits'],
  authenticate,
  async (req: AuthRequest, res: Response) => {
    const teamIdParam = req.params.teamId;
    const teamId = parseInt(typeof teamIdParam === 'string' ? teamIdParam : teamIdParam[0], 10);
    const scope = req.query.scope === undefined ? 'project' : req.query.scope;

    if (Number.isNaN(teamId)) {
      return res.status(400).json({ error: 'Invalid team ID' });
    }
    if (scope !== 'project' && scope !== 'mine') {
      return res.status(400).json({ error: 'Invalid commit scope' });
    }

    try {
      const team = await prisma.team.findFirst({
        where: {
          id: teamId,
          members: { some: { userId: req.userId! } },
        },
        include: {
          githubRepository: {
            include: { installation: true },
          },
        },
      });

      if (!team) {
        return res.status(404).json({ error: 'Team not found' });
      }
      if (!team.githubRepository) {
        return res.status(400).json({ error: 'This team does not have a GitHub repository connected' });
      }

      let author: string | undefined;
      if (scope === 'mine') {
        const user = await prisma.user.findUnique({
          where: { id: req.userId! },
          select: { email: true, githubLogin: true },
        });
        if (!user) {
          return res.status(404).json({ error: 'User not found' });
        }
        author = user.githubLogin || user.email;
      }

      const repository = team.githubRepository;
      const installationToken = await createInstallationAccessToken(
        repository.installation.githubInstallationId
      );
      const query = new URLSearchParams({
        sha: repository.defaultBranch || team.defaultBranch || 'HEAD',
        per_page: '100',
      });
      if (author) {
        query.set('author', author);
      }

      const commits = await githubRequest(
        `/repos/${encodeURIComponent(repository.ownerLogin)}/${encodeURIComponent(repository.name)}/commits?${query}`,
        { token: installationToken.token }
      );
      if (!Array.isArray(commits)) {
        throw new Error('GitHub returned an invalid commits response');
      }

      const formattedCommits = commits.map((commit: any) => ({
        sha: commit.sha,
        shortSha: commit.sha?.substring(0, 7) || '',
        message: commit.commit?.message || '',
        author: commit.commit?.author?.name || 'Unknown',
        email: commit.commit?.author?.email || '',
        date: commit.commit?.author?.date || '',
        htmlUrl: commit.html_url || '',
        avatarUrl: commit.author?.avatar_url || '',
        username: commit.author?.login || '',
      }));

      res.json({
        teamId,
        scope,
        branch: repository.defaultBranch || team.defaultBranch,
        repository: repository.fullName,
        author: scope === 'mine' ? author : null,
        commits: formattedCommits,
        total: formattedCommits.length,
      });
    } catch (error: any) {
      console.error('Fetch project commits error:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch project commits' });
    }
  }
);

router.get(
  ['/tickets/:ticketId/commits', '/api/github/tickets/:ticketId/commits'],
  authenticate,
  async (req: AuthRequest, res: Response) => {
    const ticketIdParam = req.params.ticketId;
    const ticketId = parseInt(typeof ticketIdParam === 'string' ? ticketIdParam : ticketIdParam[0], 10);

    if (Number.isNaN(ticketId)) {
      return res.status(400).json({ error: 'Invalid ticket ID' });
    }

    try {
      const ticket = await prisma.ticket.findFirst({
        where: {
          id: ticketId,
          team: {
            members: {
              some: {
                userId: req.userId!,
              },
            },
          },
        },
        include: {
          team: {
            include: {
              githubRepository: {
                include: {
                  installation: true,
                },
              },
            },
          },
        },
      });

      if (!ticket) {
        return res.status(404).json({ error: 'Ticket not found' });
      }

      if (!ticket.team?.githubRepository) {
        return res.status(400).json({ error: 'Ticket team does not have a GitHub repository connected' });
      }

      if (!ticket.githubBranchName) {
        return res.status(400).json({ error: 'Ticket does not have a GitHub branch name' });
      }

      const repository = ticket.team.githubRepository;
      const installationToken = await createInstallationAccessToken(repository.installation.githubInstallationId);

      const commits = await githubRequestAllPages(
        `/repos/${repository.ownerLogin}/${repository.name}/commits?sha=${encodeURIComponent(ticket.githubBranchName)}`,
        installationToken.token
      );

      const formattedCommits = commits.map((commit: any) => ({
        sha: commit.sha,
        shortSha: commit.sha.substring(0, 7),
        message: commit.commit?.message || '',
        author: commit.commit?.author?.name || 'Unknown',
        email: commit.commit?.author?.email || '',
        date: commit.commit?.author?.date || new Date().toISOString(),
        htmlUrl: commit.html_url || '',
        avatarUrl: commit.author?.avatar_url || '',
        username: commit.author?.login || '',
      }));

      res.json({
        ticketId,
        branch: ticket.githubBranchName,
        repository: `${repository.ownerLogin}/${repository.name}`,
        commits: formattedCommits,
        total: formattedCommits.length,
      });
    } catch (error: any) {
      console.error('Fetch ticket commits error:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch ticket commits' });
    }
  }
);

const app = express();
app.use(express.json());
app.use(router);

export default app;
