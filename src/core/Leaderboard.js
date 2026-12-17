/**
 * Tabla de posiciones en Supabase por REST. La llave publicable solo permite
 * leer el ranking e insertar puntajes; las reglas viven en la base de datos.
 */
const SUPABASE_URL = 'https://tjhyvihihthdoiqbdjga.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sCi1LSwG0rkiiAG9_9Y7jw_IxK7ROEJ';
const REQUEST_TIMEOUT = 8000;

async function request (path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    if (!response.ok) {
      throw new Error(`Supabase ${response.status}`);
    }
    if (response.status === 204) {
      return null;
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  } finally {
    clearTimeout(timer);
  }
}

export function computeScore (results) {
  const killPoints = results.kills * 100;
  const comboPoints = results.maxCombo * 40;
  const hitPoints = results.hits * 5;
  const tokenPoints = results.tokens * 150;
  const timeBonus = Math.max(0, Math.round((300 - results.time) * 10));
  const damagePenalty = Math.round(results.damageTaken * 2);
  return Math.max(0, Math.min(200000, killPoints + comboPoints + hitPoints + tokenPoints + timeBonus - damagePenalty));
}

export function computeGrade (results) {
  if (results.stars >= 3 && results.maxCombo >= 25) {
    return 'S';
  }
  if (results.stars >= 3 || (results.stars >= 2 && results.maxCombo >= 15)) {
    return 'A';
  }
  if (results.stars >= 2) {
    return 'B';
  }
  return 'C';
}

export class Leaderboard {
  constructor (save) {
    this.save = save;
  }

  get playerName () {
    return this.save.profile.name || '';
  }

  async submit (entry) {
    const name = this.playerName.trim();
    if (name.length < 2) {
      return { saved: false, reason: 'name' };
    }
    const row = {
      player_name: name.slice(0, 16),
      character_id: entry.characterId,
      level_index: entry.levelIndex,
      score: entry.score,
      grade: entry.grade,
      max_combo: Math.min(9999, entry.maxCombo),
      kills: Math.min(9999, entry.kills),
      time_seconds: Math.max(10, Math.min(36000, Math.round(entry.time))),
      damage_taken: Math.min(999999, Math.round(entry.damageTaken)),
      client_id: this.save.profile.clientId
    };
    await request('scores', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=minimal' } });
    const place = await this.placeFor(entry.levelIndex, name, entry.score);
    return { saved: true, place };
  }

  async placeFor (levelIndex, name, score) {
    const rows = await request(`leaderboard?select=player_name&level_index=eq.${levelIndex}&score=gt.${score}`);
    const others = (rows || []).filter((row) => row.player_name.toLowerCase() !== name.toLowerCase());
    return others.length + 1;
  }

  async top (levelIndex, limit = 25) {
    if (levelIndex === null) {
      return request(`leaderboard_total?select=player_name,total_score,levels_played&order=total_score.desc&limit=${limit}`);
    }
    return request(`leaderboard?select=player_name,character_id,score,grade,max_combo,time_seconds&level_index=eq.${levelIndex}&order=score.desc&limit=${limit}`);
  }
}
