const $ = (id) => document.getElementById(id);
let link = null;
let timer;

function closePairing() {
  link = null;
  clearInterval(timer);
  $('pairing').hidden = true;
  $('qr').removeAttribute('src');
}

function render(s) {
  $('error').hidden = !s.error;
  $('error').textContent = s.error || '';
  $('pair').disabled = !!s.error;
  if (s.connected && link) closePairing();
  $('dot').className = s.running ? 'busy' : s.connected ? 'on' : '';
  $('text').textContent = s.error ? '시작하지 못했습니다'
    : s.waitingInput ? '폰에서 입력을 기다리는 중'
    : s.running ? '작업 중'
    : s.connected ? `${s.device?.name ?? '폰'} 연결됨`
    : s.device ? `${s.device.name} 연결 대기 중` : '연결된 폰이 없습니다';
  $('unpair').hidden = !s.device;
  $('cancel').hidden = !s.running;
  $('pair').textContent = s.device ? '다른 폰 연결하기' : '폰 연결하기';
  const el = $('logs');
  const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
  el.textContent = (s.logs ?? []).join('\n');
  if (atEnd) el.scrollTop = el.scrollHeight;
}

$('pair').onclick = async () => {
  const p = await window.tether.pair();
  if (!p) return;
  closePairing();
  link = p.link;
  $('qr').src = p.qr;
  $('pairing').hidden = false;
  const tick = () => {
    const left = Math.ceil((p.expiresAt - Date.now()) / 1000);
    if (left <= 0) return closePairing();
    $('hint').textContent = `같은 Wi-Fi에 연결된 폰의 TetherCat 앱으로 스캔하세요. ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} 남음`;
  };
  tick();
  timer = setInterval(tick, 1000);
};
$('copy').onclick = async () => {
  if (!link) return;
  await navigator.clipboard.writeText(link);
  $('copy').textContent = '복사했습니다';
  setTimeout(() => ($('copy').textContent = '연결 문자열 복사'), 1500);
};
$('unpair').onclick = () => window.tether.unpair();
$('cancel').onclick = () => window.tether.cancel();
window.tether.onState(render);
window.tether.state().then(render);
