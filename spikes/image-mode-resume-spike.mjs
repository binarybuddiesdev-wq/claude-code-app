// Throwaway spike 2: image input, set_permission_mode, set_model, --session-id, --resume.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import zlib from 'node:zlib';

const cwd = process.argv[2];
const exe = process.env.USERPROFILE + '\\.local\\bin\\claude.exe';
const short = (s) => (s.length > 400 ? s.slice(0, 400) + ` …(+${s.length - 400})` : s);

function redPng(size = 32) {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 0).map((_, i) => (i % 3 === 0 ? 255 : 0))]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function run(extraArgs, script) {
  return new Promise((resolve) => {
    const child = spawn(exe, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
      '--permission-mode', 'manual', '--permission-prompt-tool', 'stdio', '--safe-mode', ...extraArgs],
      { cwd, windowsHide: true });
    const send = (o) => child.stdin.write(JSON.stringify(o) + '\n');
    const say = (text, extra = []) => send({ type: 'user', message: { role: 'user', content: [...extra, { type: 'text', text }] } });
    let results = 0;
    child.stderr.on('data', (d) => console.log('STDERR', short(String(d))));
    createInterface({ input: child.stdout }).on('line', (line) => {
      const m = JSON.parse(line);
      if (m.type === 'system' && m.subtype === 'init') console.log('INIT session', m.session_id, 'mode', m.permissionMode, 'model', m.model);
      else if (m.type === 'control_response') console.log('CONTROL_RESPONSE', short(line));
      else if (m.type === 'assistant') console.log('ASSISTANT model', m.message.model, '|', short(JSON.stringify(m.message.content)));
      else if (m.type === 'result') { console.log('RESULT', m.subtype, '|', short(String(m.result))); script(++results, { send, say, end: () => child.stdin.end() }); }
    });
    child.on('exit', (c) => { console.log('EXIT', c); resolve(); });
    setTimeout(() => child.kill(), 120000).unref();
    script(0, { send, say, end: () => child.stdin.end() });
  });
}

const sessionId = randomUUID();
console.log('=== run 1: --session-id', sessionId);
await run(['--session-id', sessionId], (n, { send, say, end }) => {
  if (n === 0) {
    send({ type: 'control_request', request_id: 'mode-1', request: { subtype: 'set_permission_mode', mode: 'acceptEdits' } });
    say('What colour is this image? Answer with one word.', [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: redPng().toString('base64') } }]);
  } else if (n === 1) {
    send({ type: 'control_request', request_id: 'model-1', request: { subtype: 'set_model', model: 'haiku' } });
    say('Reply with the single word ok.');
  } else end();
});
console.log('=== run 2: --resume', sessionId);
await run(['--resume', sessionId], (n, { say, end }) => {
  if (n === 0) say('Which colour did you name earlier in this conversation? One word.');
  else end();
});
