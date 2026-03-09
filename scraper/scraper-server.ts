import express, { Request, Response } from 'express';
import cors from 'cors';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

let isScraping = false;

app.post('/api/scrape', (req: Request, res: Response) => {
  const keyword = req.body.keyword || 'cctv';

  if (isScraping) {
    res.status(409).json({ error: 'A scraping process is already running.' });
    return;
  }

  // Use Server-Sent Events to stream logs back
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  
  isScraping = true;
  
  // We spawn the scraper using tsx (since it's a TS file)
  const scraperPath = path.join(__dirname, 'gem-scraper.ts');
  const tsxPath = path.join(__dirname, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const child = spawn(process.execPath, [tsxPath, scraperPath, keyword], {
    cwd: path.resolve(__dirname, '..')
  });

  child.stdout.on('data', (data) => {
    const lines = data.toString().split('\n');
    lines.forEach((line: string) => {
      if (line.trim()) {
        res.write(`data: ${JSON.stringify({ log: line.trim() })}\n\n`);
      }
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().split('\n');
    lines.forEach((line: string) => {
      if (line.trim()) {
        res.write(`data: ${JSON.stringify({ log: 'ERROR: ' + line.trim() })}\n\n`);
      }
    });
  });

  child.on('close', (code) => {
    isScraping = false;
    res.write(`data: ${JSON.stringify({ done: true, code })}\n\n`);
    res.end();
  });

  child.on('error', (err) => {
    isScraping = false;
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  });
});

app.get('/api/scrape/status', (req: Request, res: Response) => {
  res.json({ isScraping });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Scraper API server running on port ${PORT}`);
});
