#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = path.join(repo, 'assets', 'podcasts.json');
const inputPath = process.argv[2];

function fail(message) {
  console.error('add-episode: ' + message);
  process.exit(1);
}

if (!inputPath) fail('usage: node tools/add-episode.mjs <episode.json>');

let episode;
try {
  episode = JSON.parse(await readFile(path.resolve(inputPath), 'utf8'));
} catch (error) {
  fail('cannot read episode JSON: ' + error.message);
}
if (!episode || typeof episode !== 'object' || Array.isArray(episode)) {
  fail('episode JSON must contain one object');
}
for (const field of ['title', 'date', 'audioUrl']) {
  if (typeof episode[field] !== 'string' || !episode[field].trim()) {
    fail('missing required field: ' + field);
  }
}
if (episode.spotifyEpisodeId != null && typeof episode.spotifyEpisodeId !== 'string') {
  fail('spotifyEpisodeId must be a string when provided');
}
if (episode.tags != null && (!Array.isArray(episode.tags) || episode.tags.some(tag => typeof tag !== 'string'))) {
  fail('tags must be an array of strings when provided');
}

let data;
try {
  data = JSON.parse(await readFile(dataPath, 'utf8'));
} catch (error) {
  fail('cannot read assets/podcasts.json: ' + error.message);
}
data.episodes ||= [];
if (episode.spotifyEpisodeId && data.episodes.some(item => item.spotifyEpisodeId === episode.spotifyEpisodeId)) {
  fail('duplicate spotifyEpisodeId: ' + episode.spotifyEpisodeId);
}
const max = data.episodes.reduce((highest, item) => Math.max(highest, Number(item.n) || 0), 0);
episode.n = Number.isInteger(episode.n) && episode.n > 0 ? episode.n : max + 1;
data.episodes.unshift(episode);
await writeFile(dataPath, JSON.stringify(data, null, 2) + '\n');
console.log(episode.n);
