import {mkdir, readFile, rename, writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import type {Database} from './model.js';
export const DATA_DIR = join(homedir(), '.vinted-ink-monitor');
export const DATA_FILE = join(DATA_DIR, 'state.json');
export async function loadDb(): Promise<Database> {
  try {
    const raw: unknown = JSON.parse(await readFile(DATA_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object' || !('watches' in raw) || !Array.isArray(raw.watches)) throw new Error('File dati non valido');
    return raw as Database;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {version: 1, watches: []};
    throw err;
  }
}
export async function saveDb(db: Database): Promise<void> {
  await mkdir(DATA_DIR, {recursive: true, mode: 0o700});
  const temp = `${DATA_FILE}.tmp`;
  await writeFile(temp, JSON.stringify(db, null, 2), {encoding: 'utf8', mode: 0o600});
  await rename(temp, DATA_FILE);
}
