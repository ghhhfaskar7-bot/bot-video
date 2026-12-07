#!/usr/bin/env node
/**
 * Sends a scenes JSON to GitHub, lets GitHub Actions render it with Remotion,
 * then downloads the mp4 back. No dependencies: only Node built-ins.
 *
 * CLI:
 *   GITHUB_TOKEN=xxx GITHUB_REPO=owner/bot-video node scripts/render.mjs --scenes scenes.json --out video.mp4
 *
 * From the bot:
 *   import {renderVideo} from './scripts/render.mjs';
 *   const {file, bytes, runUrl} = await renderVideo({scenes, theme});
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readZipEntries} from './unzip.mjs';

const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const readJson = (value, what) => {
  if (value == null) return undefined;
  if (typeof value === 'object') return value;
  const file = path.resolve(String(value));
  if (!fs.existsSync(file)) throw new Error(`${what} not found: ${file}`);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${what} is not valid JSON (${file}): ${error.message}`);
  }
};

const mergeDeep = (base, patch) => {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return base;
  const out = {...base};
  for (const [key, value] of Object.entries(patch)) {
    const current = out[key];
    const bothObjects =
      value && typeof value === 'object' && !Array.isArray(value) &&
      current && typeof current === 'object' && !Array.isArray(current);
    out[key] = bothObjects ? mergeDeep(current, value) : value;
  }
  return out;
};

const buildProps = ({scenes, theme}) => {
  const scenesJson = readJson(scenes, 'scenes');
  if (!scenesJson) throw new Error('scenes JSON is required');
  const themeJson = readJson(theme, 'theme');
  const props = {...scenesJson};
  if (themeJson) props.theme = mergeDeep(props.theme ?? {}, themeJson);
  if (!Array.isArray(props.scenes) || props.scenes.length === 0) {
    throw new Error('scenes JSON needs a non-empty "scenes" array');
  }
  return props;
};

const makeClient = (token) => {
  const call = async (method, url, body) => {
    const full = url.startsWith('http') ? url : `${API}${url}`;
    const res = await fetch(full, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'bot-video',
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
      const detail = (json && (json.message || json.error)) || text.slice(0, 300) || res.statusText;
      const error = new Error(`${method} ${url} -> ${res.status}: ${detail}`);
      error.status = res.status;
      throw error;
    }
    return json;
  };
  return {call};
};

export async function renderVideo(options = {}) {
  const token = options.token || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repo = options.repo || process.env.GITHUB_REPO;
  const workflowFile = options.workflow || 'render.yml';
  const scenesPath = options.scenesPath || 'public/scenes.json';
  const timeoutMinutes = Number(options.timeoutMinutes ?? 25);
  const log = options.log === false ? () => {} : options.log || ((m) => process.stderr.write(`${m}\n`));

  if (!token) throw new Error('GITHUB_TOKEN is missing (create a token with repo + workflow access)');
  if (!repo || !/^[^/]+\/[^/]+$/.test(repo)) throw new Error('repo must look like owner/name');

  const props = buildProps(options);
  const jobId = crypto.randomBytes(5).toString('hex');
  const client = makeClient(token);

  const repoInfo = await client.call('GET', `/repos/${repo}`);
  const branch = options.branch || repoInfo.default_branch || 'main';
  log(`repo ${repo} (${branch}) · job ${jobId}`);

  let sha;
  try {
    const existing = await client.call('GET', `/repos/${repo}/contents/${scenesPath}?ref=${encodeURIComponent(branch)}`);
    sha = existing.sha;
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  await client.call('PUT', `/repos/${repo}/contents/${scenesPath}`, {
    message: `scenes ${jobId}`,
    content: Buffer.from(JSON.stringify(props, null, 2), 'utf8').toString('base64'),
    branch,
    ...(sha ? {sha} : {}),
  });
  log('scenes uploaded');

  await client.call('POST', `/repos/${repo}/actions/workflows/${workflowFile}/dispatches`, {
    ref: branch,
    inputs: {job_id: jobId, scenes_path: scenesPath},
  });
  log('render queued on GitHub Actions');

  const runName = `render ${jobId}`;
  const deadline = Date.now() + timeoutMinutes * 60 * 1000;
  let runId = null;

  while (!runId && Date.now() < deadline) {
    await sleep(4000);
    const list = await client.call('GET', `/repos/${repo}/actions/runs?event=workflow_dispatch&per_page=20`);
    const match = (list.workflow_runs || []).find(
      (run) => run.display_title === runName || run.name === runName,
    );
    if (match) runId = match.id;
  }
  if (!runId) throw new Error('the workflow never started (is render.yml on the default branch?)');

  const runUrl = `https://github.com/${repo}/actions/runs/${runId}`;
  log(`running: ${runUrl}`);

  let run = null;
  while (Date.now() < deadline) {
    run = await client.call('GET', `/repos/${repo}/actions/runs/${runId}`);
    if (run.status === 'completed') break;
    log(`  ${run.status}${run.status === 'in_progress' ? '…' : ''}`);
    await sleep(6000);
  }
  if (!run || run.status !== 'completed') throw new Error(`render timed out after ${timeoutMinutes} min: ${runUrl}`);

  if (run.conclusion !== 'success') {
    let failed = '';
    try {
      const jobs = await client.call('GET', `/repos/${repo}/actions/runs/${runId}/jobs`);
      const steps = (jobs.jobs || [])
        .flatMap((job) => job.steps || [])
        .filter((step) => step.conclusion === 'failure')
        .map((step) => step.name);
      if (steps.length) failed = ` (failed at: ${steps.join(', ')})`;
    } catch {
      /* log lookup is best effort */
    }
    throw new Error(`render failed: ${run.conclusion}${failed} — ${runUrl}`);
  }

  const artifacts = await client.call('GET', `/repos/${repo}/actions/runs/${runId}/artifacts`);
  const artifact =
    (artifacts.artifacts || []).find((a) => a.name === `video-${jobId}`) ||
    (artifacts.artifacts || [])[0];
  if (!artifact) throw new Error(`no artifact on the run: ${runUrl}`);

  const zipRes = await fetch(`${API}/repos/${repo}/actions/artifacts/${artifact.id}/zip`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'bot-video',
    },
    redirect: 'manual',
  });
  let zip;
  if (zipRes.status >= 300 && zipRes.status < 400) {
    const location = zipRes.headers.get('location');
    const blob = await fetch(location);
    if (!blob.ok) throw new Error(`artifact download failed: ${blob.status}`);
    zip = Buffer.from(await blob.arrayBuffer());
  } else if (zipRes.ok) {
    zip = Buffer.from(await zipRes.arrayBuffer());
  } else {
    throw new Error(`artifact download failed: ${zipRes.status}`);
  }

  const entry = readZipEntries(zip).find((e) => /\.mp4$/i.test(e.name));
  if (!entry) throw new Error('the artifact has no mp4 inside');

  const outFile = path.resolve(options.out || 'out/bot-video.mp4');
  fs.mkdirSync(path.dirname(outFile), {recursive: true});
  fs.writeFileSync(outFile, entry.data);
  log(`video ready: ${outFile} (${(entry.data.length / 1048576).toFixed(1)} MB)`);

  return {file: outFile, bytes: entry.data.length, jobId, runUrl};
}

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

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h) {
    process.stdout.write(
      'usage: node scripts/render.mjs --scenes scenes.json [--theme theme.json] [--out video.mp4]\n' +
        '       [--repo owner/name] [--branch main] [--timeout 25]\n' +
        'env:   GITHUB_TOKEN (required), GITHUB_REPO (owner/name)\n',
    );
    process.exit(0);
  }
  renderVideo({
    scenes: args.scenes || 'public/scenes.json',
    theme: args.theme,
    out: args.out || 'out/bot-video.mp4',
    repo: args.repo,
    branch: args.branch,
    timeoutMinutes: args.timeout,
  })
    .then((result) => {
      process.stdout.write(`${result.file}\n`);
    })
    .catch((error) => {
      process.stderr.write(`\n✖ ${error.message}\n`);
      process.exit(1);
    });
}
