import { config } from 'dotenv';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoutes } from './routes.js';

const __filenameForEnv = fileURLToPath(import.meta.url);
const __dirnameForEnv = path.dirname(__filenameForEnv);
// 加载项目根目录的 .env 文件 (server/src -> server -> root)
config({ path: path.resolve(__dirnameForEnv, '../../.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(express.json({ limit: '1mb' }));

if (process.env.NODE_ENV === 'development') {
  app.use(cors({ origin: true, credentials: true }));
}

app.use('/api', createRoutes());

const webDist = path.resolve(__dirname, '../../web/dist');
app.use(express.static(webDist));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).end();
  res.sendFile(path.join(webDist, 'index.html'));
});

const port = Number(process.env.PORT || 8080);
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`[zhuozi] listening on :${port}`);
});

