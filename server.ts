import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { buildZipArchive, type ZipFileEntry } from './src/engine/zipBuilder.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

const DEFAULT_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health and AI availability endpoint
app.get('/api/ai/status', (_req, res) => {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  res.json({
    available: hasKey,
    model: DEFAULT_MODEL,
    reason: hasKey ? null : 'Gemini API key is not configured on the server.',
  });
});

function collectFilesRecursively(
  dirPath: string,
  zipPrefix: string,
  out: ZipFileEntry[],
  extraExcludedDirs: Set<string> = new Set(),
): void {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (
      entry.name === '.gradle' ||
      entry.name === 'build' ||
      entry.name === '.idea' ||
      entry.name === 'local.properties' ||
      entry.name === '.DS_Store' ||
      entry.name === 'aistudio' ||
      extraExcludedDirs.has(entry.name)
    ) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    const zipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectFilesRecursively(fullPath, zipPath, out, extraExcludedDirs);
    } else if (entry.isFile()) {
      out.push({
        path: zipPath,
        content: new Uint8Array(fs.readFileSync(fullPath)),
      });
    }
  }
}

// Downloadable 100% free-tier native Android shell bundle (.zip)
app.get('/api/android-shell.zip', (_req, res) => {
  try {
    const files: ZipFileEntry[] = [];
    const androidDir = path.resolve(__dirname, 'android-shell');
    const workflowFile = path.resolve(__dirname, '.github/workflows/build-android-apk.yml');
    const distDir = path.resolve(__dirname, 'dist');

    collectFilesRecursively(androidDir, 'android-shell', files);

    if (fs.existsSync(workflowFile)) {
      files.push({
        path: '.github/workflows/build-android-apk.yml',
        content: new Uint8Array(fs.readFileSync(workflowFile)),
      });
    }

    // Include compiled web bundle inside assets/web/ if dist/ has been built
    if (fs.existsSync(distDir)) {
      collectFilesRecursively(distDir, 'android-shell/app/src/main/assets/web', files);
    }

    if (files.length === 0) {
      res.status(404).json({ error: 'Android shell files not found.' });
      return;
    }

    const archive = buildZipArchive(files);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="chronicle-android-shell.zip"');
    res.setHeader('Content-Length', String(archive.byteLength));
    res.send(Buffer.from(archive));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to package Android shell.';
    res.status(500).json({ error: message });
  }
});

// Downloadable complete GitHub-ready repository (.zip) including web app, Android Kotlin shell, and GitHub Actions APK workflow
app.get('/api/github-repo.zip', (_req, res) => {
  try {
    const files: ZipFileEntry[] = [];
    const rootFiles = [
      '.env.example',
      '.gitignore',
      'CHRONICLE_PROMPT_GUIDE.md',
      'README.md',
      'eslint.config.mjs',
      'firebase-applet-config.json',
      'firebase-blueprint.json',
      'firestore.rules',
      'index.html',
      'metadata.json',
      'package.json',
      'server.ts',
      'tsconfig.json',
      'vite.config.ts',
    ];

    for (const rel of rootFiles) {
      const fullPath = path.resolve(__dirname, rel);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        files.push({
          path: rel,
          content: new Uint8Array(fs.readFileSync(fullPath)),
        });
      }
    }

    const rootDirs = ['src', 'android-shell', '.github', 'public'];
    const skipDirs = new Set(['node_modules', 'dist', '.git', '.aistudio', '.playwright-cli', 'web']);
    for (const dir of rootDirs) {
      const fullDir = path.resolve(__dirname, dir);
      collectFilesRecursively(fullDir, dir, files, skipDirs);
    }

    if (files.length === 0) {
      res.status(404).json({ error: 'Repository files not found.' });
      return;
    }

    const archive = buildZipArchive(files);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="chronicle-github-repo.zip"');
    res.setHeader('Content-Length', String(archive.byteLength));
    res.send(Buffer.from(archive));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to package GitHub repository.';
    res.status(500).json({ error: message });
  }
});

// Connection test endpoint
app.post('/api/ai/test', async (_req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      ok: false,
      error: 'Gemini API key is not configured in the server environment.',
    });
    return;
  }
  try {
    const response = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: 'Reply with OK',
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    res.json({
      ok: true,
      model: DEFAULT_MODEL,
      reply: (response.text ?? 'OK').trim().slice(0, 60),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to connect to Gemini API.';
    res.status(500).json({ ok: false, error: message });
  }
});

// AI Dump processing endpoint (converts chapter prompt into canonical Chronicle formulas)
app.post('/api/ai/dump', async (req, res) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI Dump requires a configured GEMINI_API_KEY in the server environment.',
    });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
  const userPrompt = typeof body.userPrompt === 'string' ? body.userPrompt : '';
  const previousOutput = typeof body.previousOutput === 'string' ? body.previousOutput : undefined;
  const repairDiagnostics = Array.isArray(body.repairDiagnostics)
    ? body.repairDiagnostics
        .filter((item): item is string => typeof item === 'string')
        .slice(0, 50)
        .map((item) => item.slice(0, 1000))
    : undefined;

  if (!systemPrompt.trim() || !userPrompt.trim()) {
    res.status(400).json({ error: 'Missing systemPrompt or userPrompt.' });
    return;
  }
  if (
    systemPrompt.length > 40_000 ||
    userPrompt.length > 200_000 ||
    (previousOutput && previousOutput.length > 200_000)
  ) {
    res.status(413).json({ error: 'Prompt payload exceeds maximum allowed size.' });
    return;
  }

  try {
    let contents = userPrompt;
    if (repairDiagnostics && repairDiagnostics.length > 0 && previousOutput) {
      contents =
        `${userPrompt}\n\n` +
        `PREVIOUS OUTPUT HAD SYNTAX OR VALIDATION ERRORS:\n${previousOutput}\n\n` +
        `ERRORS TO FIX:\n${repairDiagnostics.map((d) => `- ${d}`).join('\n')}\n\n` +
        `Return ONLY the corrected canonical formulas, one per line, preserving valid evidence quotes.`;
    }

    const response = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents,
      config: {
        systemInstruction: systemPrompt,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = (response.text ?? '').trim();
    // Strip markdown code fences if the model wrapped output
    const cleaned = rawText
      .replace(/^```[a-zA-Z]*\n?/gm, '')
      .replace(/```$/gm, '')
      .trim();

    res.json({
      formulas: cleaned,
      model: DEFAULT_MODEL,
      usage: response.usageMetadata ?? null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gemini request failed.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Chronicle server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
