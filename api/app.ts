import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import auth from './auth';
import github from './github';
import health from './health';
import teams from './teams';
import tickets from './tickets';

const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:3005',
  'http://localhost:3010',
  'https://activitflow.vercel.app',
];

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || origin === 'null') {
          callback(null, true);
        } else {
          callback(new Error('CORS blocked for this origin'));
        }
      },
    })
  );
  app.use(express.json());

  app.use((req: Request, _res: Response, next: NextFunction) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    next();
  });

  app.use('/api/auth', auth);
  app.use('/api/github', github);
  app.use('/api/tickets', tickets);
  app.use('/api/health', health);
  app.use('/api/teams', teams);

  const projectRoot = process.cwd();
  app.use(express.static(projectRoot));

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) {
      res.sendFile(path.join(projectRoot, 'index.html'));
    } else {
      next();
    }
  });

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = error.message.startsWith('CORS blocked') ? 403 : 500;
    console.error(error);
    res.status(status).json({ error: status === 403 ? error.message : 'Internal server error' });
  });

  return app;
}
