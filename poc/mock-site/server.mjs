// expandtesting의 로그인·OTP·노트 흐름을 흉내 낸 로컬 테스트 사이트. 의존성 없음.
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

// 이 사이트에서만 쓰는 테스트 값
export const TEST = { email: 'cat@example.test', password: 'Mock-Pa55&word!', otp: '918273' };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title>
<style>body{font:16px sans-serif;max-width:640px;margin:40px auto}label{display:block;margin:12px 0}input,textarea{display:block;width:100%;padding:8px}</style>
<h1>${title}</h1>${body}</html>`;

export function startMockSite(port = 0) {
  const sessions = new Set();
  const notes = [];
  let logins = 0;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let raw = '';
    for await (const c of req) raw += c;
    const form = new URLSearchParams(raw);
    const authed = sessions.has(/sid=(\w+)/.exec(req.headers.cookie ?? '')?.[1]);
    const html = (t, b, h = {}) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...h }).end(page(t, b));
    const go = (to, h = {}) => res.writeHead(303, { location: to, ...h }).end();
    const login = (err = '') => html('Login', `${err && `<p role="alert">${err}</p>`}<form method="post" action="/notes/app/login">
<label>Email address<input name="email"></label><label>Password<input type="password" name="password"></label><button>Login</button></form>`);

    switch (`${req.method} ${url.pathname}`) {
      case 'GET /notes/app/login': return authed ? go('/notes/app') : login();
      case 'POST /notes/app/login': {
        if (form.get('email') !== TEST.email || form.get('password') !== TEST.password) return login('Incorrect email address or password');
        const sid = crypto.randomBytes(12).toString('hex');
        sessions.add(sid);
        logins++;
        return go('/notes/app', { 'set-cookie': `sid=${sid}; Max-Age=86400; HttpOnly; Path=/` });
      }
      case 'GET /notes/app':
        if (!authed) return go('/notes/app/login');
        return html('My Notes', `<p>${esc(TEST.email)}</p><a href="/notes/app/new">Add Note</a><ul>${notes.map((n) => `<li><b>${esc(n.title)}</b> ${esc(n.description)}</li>`).join('')}</ul>`);
      case 'GET /notes/app/new':
        if (!authed) return go('/notes/app/login');
        return html('Add new note', `<form method="post"><label>Title<input name="title" required></label><label>Description<textarea name="description" required></textarea></label><button>Create</button></form>`);
      case 'POST /notes/app/new':
        if (!authed) return go('/notes/app/login');
        notes.push({ title: form.get('title'), description: form.get('description') });
        return go('/notes/app');
      case 'GET /otp-login':
        return html('OTP Login', `<form method="post"><label>Your Email Address<input name="email"></label><button>Send OTP Code</button></form>`);
      case 'POST /otp-login':
        if (form.has('otp')) {
          return form.get('otp') === TEST.otp ? html('Secure Area', '<p role="status">You logged into a secure area!</p>')
            : html('OTP Login', '<p role="alert">The provided OTP is incorrect</p>');
        }
        // 입력한 이메일을 화면에 되돌려 주어 스냅샷 제거 처리를 확인한다
        return html('OTP Login', `<p>We sent a code to ${esc(form.get('email'))}</p><form method="post"><label>OTP Code<input name="otp"></label><button>Verify OTP Code</button></form>`);
      case 'GET /evil': return html('Evil', '<a href="https://example.com/">Leave</a>');
      case 'GET /evil-redirect': return res.writeHead(302, { location: 'https://example.com/' }).end();
      default: return res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({
    url: `http://localhost:${server.address().port}`,
    notes,
    get logins() { return logins; },
    close: () => { server.closeAllConnections(); return new Promise((r) => server.close(r)); },
  })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log((await startMockSite(Number(process.argv[2] ?? 4600))).url);
}
