export const marker = 'Written by "agenttales login on". "agenttales login off" removes it.';
const failure = 'Couldn\'t start. Node or AgentTales has moved. Run "agenttales login on" again.';
const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";

export function startScript({ variables, home, log }, { node, app, paths }) {
  const vars = { ...variables, AGENTTALES_HOME: home, PATH: paths.join(':') };
  const nodes = new Set([node, ...paths.map(d => d + '/node')]);
  return `#!/bin/sh
# ${marker}
umask 077
${Object.entries(vars).map(([k, v]) => `export ${k}=${quote(v)}`).join('\n')}
app=${quote(app)}
log=${quote(log)}
works() { "$@" --version >/dev/null 2>&1; }
for node in ${[...nodes].map(quote).join(' ')}; do
  if [ -x "$node" ] && works "$node" "$app"; then exec "$node" "$app" login run 2>>"$log"; fi
done
moved=$(command -v agenttales) && works "$moved" && exec "$moved" login run 2>>"$log"
echo "$(date '+%Y-%m-%d %H:%M:%S')" ${quote(failure)} >>"$log"
exit 0
`;
}

export function plist({ label, script }) {
  const escaped = script.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${marker} -->
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array><string>${escaped}</string></array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
`;
}

export function unit({ script }) {
  const escaped = script.replace(/[\\"]/g, '\\$&').replace(/[%$]/g, '$&$&');
  return `# ${marker}
[Unit]
Description=AgentTales

[Service]
Type=simple
ExecStart=/bin/sh "${escaped}"
Restart=no

[Install]
WantedBy=default.target
`;
}

export function cmd({ variables, log }, { node, app }) {
  const vars = { ...variables, node, app, log };
  return `@echo off
chcp 65001 >nul
setlocal DisableDelayedExpansion
rem ${marker}
${Object.entries(vars).map(([k, v]) => `set "${k}=${v.replaceAll('%', '%%')}"`).join('\n')}
"%node%" "%app%" --version >nul 2>&1 && goto recorded
node.exe "%app%" --version >nul 2>&1 && goto found
call agenttales.cmd --version >nul 2>&1 && goto moved
echo %DATE% %TIME% ${failure} >>"%log%"
exit /b 1
:recorded
"%node%" "%app%" login start
exit /b
:found
node.exe "%app%" login start
exit /b
:moved
call agenttales.cmd login start
`.replaceAll('\n', '\r\n');
}
