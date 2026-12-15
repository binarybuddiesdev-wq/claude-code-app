// Throwaway spike: does the installed claude hand permission prompts to a host over stdio?
// usage: node spike.mjs <cwd> <allow|deny> [extra claude args...]
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const [cwd, decision = 'allow', ...extra] = process.argv.slice(2);
const exe = process.env.USERPROFILE + '\\.local\\bin\\claude.exe';
const args = [
  '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--permission-mode', 'manual', '--permission-prompt-tool', 'stdio', ...extra,
];
const child = spawn(exe, args, { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
const send = (o) => child.stdin.write(JSON.stringify(o) + '\n');
let results = 0, deltas = 0;
const short =(s) => (s.length > 600 ? s.slice(0, 600) + ` …(+${s.length - 600})` : s);

child.stderr.on('data', (d) => console.log('STDERR', short(String(d))));
createInterface({ input: child.stdout }).on('line', (line) => {
  let m;
  try { m = JSON.parse(line); } catch { return console.log('NONJSON', short(line)); }
  const tag = m.type + (m.subtype ? '/' + m.subtype : '');
  if (m.type === 'system' && m.subtype === 'init') {
    console.log('INIT keys:', Object.keys(m).join(','), '| session', m.session_id, '| mode', m.permissionMode);
  } else if (m.type === 'control_request') {
    console.log('CONTROL_REQUEST', short(line));
    if (m.request?.subtype === 'can_use_tool') {
      const response = decision === 'allow'
        ? { behavior: 'allow', updatedInput: m.request.input }
        : { behavior: 'deny', message: 'User denied this action.' };
      send({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response } });
    }
  } else if (m.type === 'result') {
    console.log('RESULT', m.subtype, 'is_error', m.is_error, 'turns', m.num_turns, '|', short(String(m.result)));
    if (++results === 1) {
      // second turn in the same process, then interrupt it
      send({ type: 'user', message: { role: 'user', content: [{ type: 'text', text:
        'Write the numbers 1 to 400, one per line, with a short sentence about each.' }] } });
      setTimeout(() => { console.log('>>> sending interrupt');
        send({ type: 'control_request', request_id: 'int-1', request: { subtype: 'interrupt' } }); }, 4000);
    } else child.stdin.end();
  } else if (m.type === 'control_response') {
    console.log('CONTROL_RESPONSE', short(line));
  } else if (m.type === 'stream_event') {
    if (++deltas <= 3) console.log('stream_event', short(line));
  } else {
    console.log(tag, short(line));
  }
});
child.on('exit', (c) => { console.log('EXIT', c); process.exit(0); });
setTimeout(() => { console.log('TIMEOUT'); child.kill(); }, 150000);

send({ type: 'user', message: { role: 'user', content: [{ type: 'text', text:
  'Use the Write tool to create hello.txt in the current directory containing exactly: hi. Then reply with the single word done.' }] } });
