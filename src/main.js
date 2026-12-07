import { createClient } from '@supabase/supabase-js';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { CAPACITY, normalizeOccupancy, retryDelay } from './availability.js';
import { parseQrAccess } from './qr-access.js';
import { renderQrPoster } from './qr-poster.js';
import './style.css';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'https://okgwawbgbtfgnnwwbrbd.supabase.co',
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_fFgPjnbU7g1ocTEuAuZ_Fw_A-yO0kH7',
);
const $ = (selector) => document.querySelector(selector);
const storageKey = 'porto-gabriel-gym-checkin';
const checkinDialog = $('#checkin-dialog');
const qrDialog = $('#qr-dialog');
const REQUEST_TIMEOUT_MS = 8000;
const pageUrl = new URL(window.location.href);
let scannedCode = pageUrl.searchParams.get('checkin');
let hasScannedCode = scannedCode !== null;
let accessCode = scannedCode && /^[0-9a-f]{64}$/.test(scannedCode) ? scannedCode : null;
scannedCode = null;
if (pageUrl.searchParams.has('checkin')) {
  pageUrl.searchParams.delete('checkin');
  history.replaceState(history.state, '', pageUrl);
}
let occupied = null;
let nextExit = null;
let availabilityLoaded = false;
let connectionState = 'connecting';
let failures = 0;
let pollTimer;
let activeRequest;
let refreshSequence = 0;
let checkin = null;
let checkinPending = false;
let checkoutPending = false;
let checkoutComplete = false;
let qrGeneration = 0;
let scannerGeneration = 0;
let scannerStream = null;
let scannerFrame = 0;

function setText(selector, value) {
  const element = $(selector);
  if (element.textContent !== value) element.textContent = value;
}

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.token && Date.parse(saved.endsAt) > Date.now()) checkin = saved;
  else localStorage.removeItem(storageKey);
} catch (error) {
  console.error('Não foi possível recuperar o check-in neste dispositivo.', error);
  $('#form-message').textContent = 'Não foi possível acessar o armazenamento deste dispositivo.';
}

function renderCheckin() {
  if (checkin && !checkoutPending && Date.parse(checkin.endsAt) <= Date.now()) {
    checkin = null;
    localStorage.removeItem(storageKey);
  }
  $('#checkin-form').hidden = Boolean(checkin) || checkoutComplete;
  $('#active-checkin').hidden = !checkin || checkoutComplete;
  $('#checkout-complete').hidden = !checkoutComplete;
  checkinDialog.setAttribute('aria-labelledby', checkoutComplete ? 'checkout-complete-title' : checkin ? 'active-title' : 'checkin-title');
  $('#checkin-card-title').hidden = Boolean(checkin);
  $('#checkout-card-title').hidden = !checkin;
  setText('#checkin-card-copy', checkin
    ? 'Ao terminar, faça seu check-out para liberar a vaga.'
    : 'Faça seu check-in e ajude seus vizinhos a se planejarem.');
  const actionLabel = checkin ? 'Fazer check-out' : 'Fazer check-in';
  setText('#open-checkin-label', actionLabel);
  setText('#mobile-checkin-label', actionLabel);
  if (checkin) {
    const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(checkin.endsAt));
    setText('#active-until', `Sua vaga está reservada até ${time}.`);
  }
  $('#submit-checkin').disabled = checkinPending || !accessCode || connectionState !== 'live' || occupied === null || occupied >= CAPACITY;
  setText('#access-message', accessCode ? 'QR Code lido. Escolha o tempo e confirme seu check-in.' : hasScannedCode
    ? 'QR Code inválido. Escaneie o código atual da academia.'
    : 'Para fazer check-in, escaneie o QR Code disponível na academia.');
  setText('#checkin-availability', !availabilityLoaded
    ? 'Consultando disponibilidade...'
    : connectionState !== 'live'
    ? 'Não foi possível consultar a disponibilidade. Tente novamente.'
    : occupied >= CAPACITY ? 'A academia está lotada. Aguarde a liberação de uma vaga.' : '');
  $('#refresh-checkin').hidden = !availabilityLoaded || connectionState === 'live';
}

function renderAvailability() {
  setText('#occupied', occupied === null ? '—' : String(occupied));
  document.querySelectorAll('.meter span').forEach((segment, index) => {
    segment.classList.toggle('filled', occupied !== null && index < occupied);
  });
  const meter = $('#occupancy-meter');
  if (occupied === null) {
    meter.removeAttribute('role');
    meter.removeAttribute('aria-valuenow');
    meter.removeAttribute('aria-valuemin');
    meter.removeAttribute('aria-valuemax');
    meter.removeAttribute('aria-valuetext');
  } else {
    meter.setAttribute('role', 'meter');
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', String(CAPACITY));
    meter.setAttribute('aria-valuenow', String(occupied));
    meter.setAttribute('aria-valuetext', `${occupied} de ${CAPACITY} pessoas${connectionState === 'live' ? '' : ', dados desatualizados'}`);
  }
  const badgeLabels = { connecting: 'CONECTANDO', live: 'AO VIVO', stale: 'DESATUALIZADO', offline: 'OFFLINE' };
  setText('#live-label', badgeLabels[connectionState]);
  $('#live-badge').classList.toggle('not-live', connectionState !== 'live');
  const statusBox = $('#status-box');
  statusBox.classList.toggle('full', occupied === CAPACITY && connectionState === 'live');
  statusBox.classList.toggle('unavailable', connectionState !== 'live');
  $('#status-symbol').setAttribute('href', connectionState === 'live' && occupied < CAPACITY ? '#icon-check' : '#icon-alert');
  if (connectionState === 'connecting') {
    setText('#occupancy-text', 'Consultando disponibilidade...');
    setText('#status-title', 'Consultando disponibilidade');
    setText('#status-description', 'Aguarde um instante.');
  } else if (connectionState === 'offline') {
    setText('#occupancy-text', 'Não foi possível consultar a ocupação.');
    setText('#status-title', 'Disponibilidade indisponível');
    setText('#status-description', 'Tente atualizar novamente em instantes.');
  } else if (connectionState === 'stale') {
    setText('#occupancy-text', 'pessoas na última consulta');
    setText('#status-title', 'Dados desatualizados');
    setText('#status-description', 'Não é possível confirmar a ocupação agora. Tente atualizar.');
  } else {
    const available = CAPACITY - occupied;
    setText('#occupancy-text', occupied === 1 ? 'pessoa treinando agora' : 'pessoas treinando agora');
    setText('#status-title', available ? 'Espaço disponível' : 'Capacidade máxima atingida');
    setText('#status-description', available
      ? `${available} ${available === 1 ? 'vaga disponível' : 'vagas disponíveis'} para você treinar.`
      : nextExit
        ? `Previsão de vaga: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(nextExit)}. Pode liberar antes se alguém sair.`
        : 'Previsão de vaga indisponível. Tente atualizar novamente.');
  }
  renderCheckin();
}

function scheduleRefresh() {
  clearTimeout(pollTimer);
  if (document.hidden) return;
  pollTimer = setTimeout(refreshAvailability, retryDelay(failures));
}

async function refreshAvailability() {
  clearTimeout(pollTimer);
  const sequence = ++refreshSequence;
  activeRequest?.abort();
  const controller = new AbortController();
  activeRequest = controller;
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let data;
  let error;
  try {
    ({ data, error } = await supabase.rpc('gym_availability').abortSignal(controller.signal));
  } catch (requestError) {
    error = requestError;
  } finally {
    clearTimeout(timeout);
  }
  if (sequence !== refreshSequence) return;
  activeRequest = null;
  availabilityLoaded = true;
  const normalized = Array.isArray(data) ? normalizeOccupancy(data[0]?.occupied) : null;
  if (error || normalized === null) {
    console.error('Erro ao consultar a disponibilidade:', error || data);
    failures += 1;
    connectionState = occupied === null ? 'offline' : 'stale';
    if (occupied === null) setText('#updated', 'Não foi possível atualizar');
  } else {
    failures = 0;
    connectionState = 'live';
    occupied = normalized;
    if (data[0].occupied > CAPACITY) console.warn('Ocupação acima da capacidade:', data[0].occupied);
    const parsedExit = typeof data[0].next_exit === 'string' ? new Date(data[0].next_exit) : null;
    nextExit = parsedExit && !Number.isNaN(parsedExit.getTime()) ? parsedExit : null;
    if (occupied === CAPACITY && !nextExit) console.error('Previsão de saída inválida:', data[0].next_exit);
    setText('#updated', `Atualizado às ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`);
  }
  renderAvailability();
  scheduleRefresh();
}

$('#refresh').addEventListener('click', refreshAvailability);
$('#refresh-checkin').addEventListener('click', refreshAvailability);

function stopScanner() {
  scannerGeneration += 1;
  cancelAnimationFrame(scannerFrame);
  scannerStream?.getTracks().forEach((track) => track.stop());
  scannerStream = null;
  $('#scanner-video').srcObject = null;
  $('#scanner').hidden = true;
}

async function startScanner() {
  stopScanner();
  if (!checkinDialog.open || checkin || accessCode || document.hidden) return;
  const generation = scannerGeneration;
  const video = $('#scanner-video');
  const message = $('#scanner-message');
  const retry = $('#retry-scanner');
  retry.hidden = true;
  message.textContent = 'Abrindo a câmera...';
  const failScanner = (error) => {
    if (generation !== scannerGeneration) return;
    console.error('Não foi possível usar a câmera:', error);
    stopScanner();
    message.textContent = 'Não foi possível usar a câmera. Verifique a permissão no navegador e use uma conexão HTTPS.';
    retry.hidden = false;
  };

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Câmera indisponível neste navegador ou contexto.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (generation !== scannerGeneration) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    scannerStream = stream;
    video.srcObject = stream;
    $('#scanner').hidden = false;
    await video.play();
    if (generation !== scannerGeneration) return;
    message.textContent = 'Aponte a câmera para o QR Code da academia.';
    stream.getVideoTracks().forEach((track) => track.addEventListener('ended', () => {
      if (generation !== scannerGeneration) return;
      stopScanner();
      message.textContent = 'A câmera foi interrompida. Tente novamente.';
      retry.hidden = false;
    }));

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Não foi possível iniciar a leitura da câmera.');
    let lastScan = 0;
    const scan = (time) => {
      if (generation !== scannerGeneration) return;
      try {
        if (video.readyState >= 2 && video.videoWidth && time - lastScan >= 100) {
          lastScan = time;
          canvas.width = Math.min(video.videoWidth, 640);
          canvas.height = Math.round(video.videoHeight * canvas.width / video.videoWidth);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const result = jsQR(image.data, image.width, image.height);
          if (result) {
            const code = parseQrAccess(result.data, window.location.href);
            if (code) {
              accessCode = code;
              hasScannedCode = true;
              stopScanner();
              message.textContent = '';
              renderCheckin();
              return;
            }
            message.textContent = 'QR Code inválido. Aponte para o código da academia.';
          }
        }
        scannerFrame = requestAnimationFrame(scan);
      } catch (error) {
        failScanner(error);
      }
    };
    scannerFrame = requestAnimationFrame(scan);
  } catch (error) {
    failScanner(error);
  }
}

$('#retry-scanner').addEventListener('click', startScanner);
checkinDialog.addEventListener('close', () => {
  stopScanner();
  $('#scanner-message').textContent = '';
  $('#retry-scanner').hidden = true;
});
function openCheckin() {
  checkoutComplete = false;
  renderCheckin();
  checkinDialog.showModal();
  startScanner();
}
$('#open-checkin').addEventListener('click', openCheckin);
$('#mobile-checkin').addEventListener('click', openCheckin);
$('#open-privacy').addEventListener('click', () => $('#privacy-dialog').showModal());
$('#privacy-dialog').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.currentTarget.close();
  }
});
document.querySelectorAll('[data-close]').forEach((button) => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
});

$('#checkin-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (checkinPending || checkin || !accessCode || connectionState !== 'live' || occupied === null || occupied >= CAPACITY) return;
  const button = $('#submit-checkin');
  const message = $('#form-message');
  checkinPending = true;
  button.disabled = true;
  message.textContent = 'Registrando seu check-in...';
  const { data, error } = await supabase.rpc('gym_check_in', { duration_minutes: Number($('#duration').value), access_code: accessCode });
  if (error || !data?.[0]?.checkin_token || !data?.[0]?.ends_at) {
    console.error('Erro ao realizar check-in:', error || data);
    if (error?.hint === 'gym_access_invalid') {
      accessCode = null;
      hasScannedCode = true;
      startScanner();
    }
    message.textContent = error?.hint === 'gym_full'
      ? 'A academia acabou de lotar. Aguarde uma vaga.'
      : error?.hint === 'gym_access_invalid'
      ? 'Peça à administração o QR Code atualizado.'
      : 'Não foi possível realizar o check-in. Tente novamente.';
  } else {
    checkin = { token: data[0].checkin_token, endsAt: data[0].ends_at };
    accessCode = null;
    hasScannedCode = false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(checkin));
      message.textContent = '';
    } catch (storageError) {
      console.error('Erro ao salvar o check-in:', storageError);
      $('#checkout-message').textContent = 'Não foi possível salvar seu check-in neste dispositivo. Não feche esta página se quiser encerrá-lo antes do horário.';
    }
    renderCheckin();
  }
  await refreshAvailability();
  checkinPending = false;
  renderCheckin();
});

$('#checkout').addEventListener('click', async () => {
  if (!checkin || checkoutPending) return;
  const button = $('#checkout');
  const message = $('#checkout-message');
  checkoutPending = true;
  button.disabled = true;
  message.textContent = 'Realizando seu check-out...';
  const { data, error } = await supabase.rpc('gym_check_out', { checkin_token: checkin.token });
  if (error || typeof data !== 'boolean') {
    console.error('Erro ao realizar check-out:', error || data);
    message.textContent = 'Não foi possível realizar o check-out. Tente novamente.';
  } else {
    checkin = null;
    localStorage.removeItem(storageKey);
    message.textContent = '';
    $('#form-message').textContent = '';
    checkoutComplete = true;
    $('#checkout-complete-title').textContent = data ? 'Check-out realizado.' : 'Seu check-in já havia terminado.';
    $('#checkout-complete-copy').textContent = 'Até o próximo treino!';
    renderCheckin();
    await refreshAvailability();
  }
  checkoutPending = false;
  button.disabled = false;
});

$('#open-qr').addEventListener('click', () => qrDialog.showModal());
$('#qr-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const generation = ++qrGeneration;
  const output = $('#qr-canvas');
  const qrCanvas = document.createElement('canvas');
  const poster = document.createElement('canvas');
  output.hidden = true;
  $('#download-qr').disabled = true;
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('checkin', $('#qr-secret').value);
  url.hash = '';
  try {
    await QRCode.toCanvas(qrCanvas, url.toString(), { width: 620, margin: 4, color: { dark: '#183d32', light: '#ffffff' } });
    renderQrPoster(poster, qrCanvas);
    if (generation !== qrGeneration || !qrDialog.open) return;
    output.width = poster.width;
    output.height = poster.height;
    output.getContext('2d').drawImage(poster, 0, 0);
    output.hidden = false;
    $('#qr-secret').value = '';
    $('#qr-caption').textContent = 'Baixe e imprima a arte para instalar na academia.';
    $('#download-qr').disabled = false;
  } catch (error) {
    console.error('Erro ao gerar QR Code:', error);
    if (generation !== qrGeneration || !qrDialog.open) return;
    $('#qr-caption').textContent = 'Não foi possível gerar o QR Code. Tente novamente.';
    $('#download-qr').disabled = true;
  }
});
qrDialog.addEventListener('close', () => {
  qrGeneration += 1;
  $('#qr-form').reset();
  const canvas = $('#qr-canvas');
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  canvas.hidden = true;
  $('#download-qr').disabled = true;
  $('#qr-caption').textContent = 'O cartaz incluirá o QR Code com o código de acesso da academia.';
});
$('#download-qr').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = 'cartaz-academia-porto-sao-gabriel.png';
  link.href = $('#qr-canvas').toDataURL('image/png');
  link.click();
});

renderAvailability();
if (!document.hidden) refreshAvailability();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopScanner();
    clearTimeout(pollTimer);
    refreshSequence += 1;
    activeRequest?.abort();
    activeRequest = null;
    if (occupied !== null) connectionState = 'stale';
    renderAvailability();
  } else {
    refreshAvailability();
    if (checkinDialog.open && !checkin && !accessCode && !checkoutComplete) startScanner();
  }
});
if (hasScannedCode) {
  checkinDialog.showModal();
  startScanner();
}
