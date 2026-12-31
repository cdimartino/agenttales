import { fail, out } from '../cli.js';

export const order = 55;
export const help = '  agenttales login on|off|status  start at login (preview with on --dry-run)';
export const options = { 'dry-run': { type: 'boolean' }, json: { type: 'boolean' } };

export async function run(v, [action, ...extra]) {
  const { places } = await import('../login/places.js');
  const p = places();
  if (!extra.length && (!v['dry-run'] || action === 'on')) {
    if (action === 'run') return (await import('../login/keeper.js')).runKeeper(p);
    if (action === 'start') return (await import('../login/systems.js')).startHidden(p);
    const login = await import('../login/index.js');
    if (action === 'on') return login.on(p, v);
    if (action === 'off') return login.off(p);
    if (action === 'status') {
      const status = await login.look(p);
      if (v.json) out(JSON.stringify(status, null, 2));
      else {
        for (const { say } of status.problems) out(say);
        if (!status.on) out('Start at login is off. Turning it on writes these files.');
        for (const file of status.files) out('  ' + file);
        if (status.on) out('Log at ' + status.log);
      }
      return status.problems.every(s => s.ok) ? 0 : 1;
    }
  }
  return fail('Use "agenttales login on", "off" or "status".');
}

export async function check() {
  try {
    const { places } = await import('../login/places.js');
    return await (await import('../login/index.js')).check(places());
  } catch (e) { return [{ ok: false, say: e.message }]; }
}
