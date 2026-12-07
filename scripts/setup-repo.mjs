#!/usr/bin/env node
/**
 * One-time setup: creates the GitHub repo and uploads every project file.
 * Needs a token with repo + workflow access (classic PAT: check "repo" and "workflow").
 *
 *   GITHUB_TOKEN=ghp_xxx node scripts/setup-repo.mjs --repo bot-video
 */
import fs from 'node:fs';
import path from 'node:path';

const API = 'https://api.github.com';

const parseArgs = (argv) => {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
};

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const args = parseArgs(process.argv.slice(2));
const repoName = args.repo || 'bot-video';
const isPrivate = Boolean(args.private);
const root = path.resolve(args.dir || process.cwd());

const call = async (method, url, body) => {
  const res = await fetch(url.startsWith('http') ? url : `${API}${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'bot-video-setup',
      ...(body ? {'Content-Type': 'application/json'} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  if (!res.ok) {
    const detail = (json && (json.message || json.error)) || text.slice(0, 300);
    const error = new Error(`${method} ${url} -> ${res.status}: ${detail}`);
    error.status = res.status;
    throw error;
  }
  return json;
};

const SKIP_DIRS = new Set(['node_modules', '.git', 'out', '.cache', 'dist']);
const SKIP_FILES = new Set(['.env']);
const MAX_BYTES = 5 * 1024 * 1024;

const walk = (dir, files = []) => {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name.startsWith('.git') && entry.name !== '.github') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, files);
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(entry.name)) continue;
      if (/\.mp4$/i.test(entry.name)) continue;
      if (fs.statSync(full).size > MAX_BYTES) continue;
      files.push(full);
    }
  }
  return files;
};

const main = async () => {
  if (!token) throw new Error('GITHUB_TOKEN is missing');
  if (!fs.existsSync(path.join(root, 'package.json'))) {
    throw new Error(`run this inside the project folder (package.json not found in ${root})`);
  }

  const me = await call('GET', '/user');
  const owner = args.owner || me.login;

  let repo;
  try {
    repo = await call('POST', '/user/repos', {
      name: repoName,
      private: isPrivate,
      description: 'Vertical videos rendered on GitHub Actions with Remotion',
      auto_init: true,
    });
    process.stdout.write(`created ${repo.full_name}\n`);
  } catch (error) {
    if (error.status !== 422) throw error;
    repo = await call('GET', `/repos/${owner}/${repoName}`);
    process.stdout.write(`repo already exists: ${repo.full_name}\n`);
  }

  const branch = repo.default_branch || 'main';
  const files = walk(root).sort();
  process.stdout.write(`uploading ${files.length} files to ${branch}…\n`);

  for (const file of files) {
    const repoPath = path.relative(root, file).split(path.sep).join('/');
    let sha;
    try {
      const existing = await call('GET', `/repos/${owner}/${repoName}/contents/${repoPath}?ref=${branch}`);
      sha = existing.sha;
    } catch (error) {
      if (error.status !== 404) throw error;
    }
    await call('PUT', `/repos/${owner}/${repoName}/contents/${repoPath}`, {
      message: `add ${repoPath}`,
      content: fs.readFileSync(file).toString('base64'),
      branch,
      ...(sha ? {sha} : {}),
    });
    process.stdout.write(`  ✓ ${repoPath}\n`);
  }

  process.stdout.write(
    `\ndone.\n\nset this once in Termux:\n  export GITHUB_REPO="${owner}/${repoName}"\n\n` +
      `then render with:\n  node scripts/render.mjs --scenes scenes.json --out video.mp4\n\n` +
      `repo: https://github.com/${owner}/${repoName}\n`,
  );
};

main().catch((error) => {
  process.stderr.write(`\n✖ ${error.message}\n`);
  process.exit(1);
});
