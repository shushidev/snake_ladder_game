import fs from 'node:fs';

// Employee roster: only people whose employee ID is in this CSV can join the game.
// Expected columns (header row required): "Employee Number", "Display Name",
// and optionally a status column; rows whose status is not "Working" are skipped.

// "kpdh - 786" -> "KPDH-786": ignore case and spaces so people can type IDs naturally.
export const normalizeEmployeeId = (id) => String(id ?? '').toUpperCase().replace(/\s+/g, '');

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

export function loadEmployees(file) {
  const map = new Map(); // normalized id -> display name
  if (!file || !fs.existsSync(file)) {
    console.warn(`  ⚠ Employee list not found at ${file}. Anyone with the room code can join.`);
    return map;
  }
  const lines = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return map;
  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idCol = Math.max(0, header.findIndex((h) => /employee\s*(number|id|no|code)|^id$|emp/.test(h)));
  const nameCol = header.findIndex((h) => /name/.test(h));
  const statusCol = header.findIndex((h) => /status/.test(h));
  for (const line of lines.slice(1)) {
    const cols = parseCsvLine(line);
    const id = normalizeEmployeeId(cols[idCol]);
    if (!id) continue;
    if (statusCol >= 0 && cols[statusCol] && !/^working/i.test(cols[statusCol])) continue;
    map.set(id, nameCol >= 0 ? cols[nameCol] || '' : '');
  }
  return map;
}
