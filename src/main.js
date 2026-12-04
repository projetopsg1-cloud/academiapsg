import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import './style.css';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'https://okgwawbgbtfgnnwwbrbd.supabase.co',
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_fFgPjnbU7g1ocTEuAuZ_Fw_A-yO0kH7',
);
const $ = (selector) => document.querySelector(selector);
const storageKey = 'porto-gabriel-gym-checkin';
const checkinDialog = $('#checkin-dialog');
const qrDialog = $('#qr-dialog');
let occupied = null;
let nextExit = null;
let availabilityLoaded = false;
let refreshSequence = 0;
let checkin = null;
let checkinPending = false;
let checkoutPending = false;
let checkoutComplete = false;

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
  $('#checkin-card-copy').textContent = checkin
    ? 'Ao terminar, faça seu check-out para liberar a vaga.'
    : 'Faça seu check-in e ajude seus vizinhos a se planejarem.';
  $('#open-checkin').firstChild.textContent = checkin ? 'Fazer check-out ' : 'Fazer check-in ';
  if (checkin) {
    const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(checkin.endsAt));
    $('#active-until').textContent = `Sua vaga está reservada até ${time}.`;
  }
  $('#submit-checkin').disabled = checkinPending || occupied === null || occupied >= 4;
  $('#checkin-availability').textContent = !availabilityLoaded
    ? 'Consultando disponibilidade...'
    : occupied === null
    ? 'Não foi possível consultar a disponibilidade. Tente novamente.'
    : occupied >= 4 ? 'A academia está lotada. Aguarde a liberação de uma vaga.' : '';
  $('#refresh-checkin').hidden = !availabilityLoaded || occupied !== null;
}

function renderAvailability() {
  $('#occupied').textContent = occupied === null ? '—' : occupied;
  document.querySelectorAll('.meter span').forEach((segment, index) => {
    segment.classList.toggle('filled', occupied !== null && index < occupied);
  });
  const statusBox = $('#status-box');
  statusBox.classList.toggle('full', occupied === 4);
  statusBox.classList.toggle('unavailable', occupied === null);
  if (occupied === null) {
    $('#occupancy-text').textContent = 'Não foi possível consultar a ocupação.';
    $('#status-icon').textContent = '!';
    $('#status-title').textContent = 'Disponibilidade indisponível';
    $('#status-description').textContent = 'Tente atualizar novamente em instantes.';
  } else {
    const available = 4 - occupied;
    $('#occupancy-text').textContent = occupied === 1 ? 'pessoa treinando agora' : 'pessoas treinando agora';
    $('#status-icon').textContent = available ? '✓' : '!';
    $('#status-title').textContent = available ? 'Espaço disponível' : 'Capacidade máxima atingida';
    $('#status-description').textContent = available
      ? `${available} ${available === 1 ? 'vaga disponível' : 'vagas disponíveis'} para você treinar.`
      : nextExit
        ? `Previsão de vaga: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(nextExit)}. Pode liberar antes se alguém sair.`
        : 'Previsão de vaga indisponível. Tente atualizar novamente.';
  }
  renderCheckin();
}

async function refreshAvailability() {
  const sequence = ++refreshSequence;
  const { data, error } = await supabase.rpc('gym_availability');
  if (sequence !== refreshSequence) return;
  availabilityLoaded = true;
  if (error || !Array.isArray(data) || !Number.isInteger(data[0]?.occupied) || data[0].occupied < 0 || data[0].occupied > 4) {
    console.error('Erro ao consultar a disponibilidade:', error || data);
    occupied = null;
    nextExit = null;
    $('#updated').textContent = 'Não foi possível atualizar';
  } else {
    occupied = data[0].occupied;
    const parsedExit = typeof data[0].next_exit === 'string' ? new Date(data[0].next_exit) : null;
    nextExit = parsedExit && !Number.isNaN(parsedExit.getTime()) ? parsedExit : null;
    if (occupied === 4 && !nextExit) console.error('Previsão de saída inválida:', data[0].next_exit);
    $('#updated').textContent = `Atualizado às ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
  }
  renderAvailability();
}

$('#refresh').addEventListener('click', refreshAvailability);
$('#refresh-checkin').addEventListener('click', refreshAvailability);
$('#open-checkin').addEventListener('click', () => {
  checkoutComplete = false;
  renderCheckin();
  checkinDialog.showModal();
});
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
  if (checkinPending || checkin || occupied === null || occupied >= 4) return;
  const button = $('#submit-checkin');
  const message = $('#form-message');
  checkinPending = true;
  button.disabled = true;
  message.textContent = 'Registrando seu check-in...';
  const { data, error } = await supabase.rpc('gym_check_in', { duration_minutes: Number($('#duration').value) });
  if (error || !data?.[0]?.checkin_token || !data?.[0]?.ends_at) {
    console.error('Erro ao realizar check-in:', error || data);
    message.textContent = error?.message?.includes('lotada')
      ? 'A academia acabou de lotar. Aguarde uma vaga.'
      : 'Não foi possível realizar o check-in. Tente novamente.';
  } else {
    checkin = { token: data[0].checkin_token, endsAt: data[0].ends_at };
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

$('#open-qr').addEventListener('click', async () => {
  $('#download-qr').disabled = true;
  qrDialog.showModal();
  const url = new URL(window.location.href);
  url.search = '?checkin=1';
  url.hash = '';
  try {
    await QRCode.toCanvas($('#qr-canvas'), url.toString(), { width: 240, margin: 2, color: { dark: '#183d32', light: '#ffffff' } });
    $('#qr-caption').textContent = 'Aponte a câmera do celular para o código.';
    $('#download-qr').disabled = false;
  } catch (error) {
    console.error('Erro ao gerar QR Code:', error);
    $('#qr-caption').textContent = 'Não foi possível gerar o QR Code. Tente novamente.';
    $('#download-qr').disabled = true;
  }
});
$('#download-qr').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = 'qr-code-academia-porto-sao-gabriel.png';
  link.href = $('#qr-canvas').toDataURL('image/png');
  link.click();
});

renderCheckin();
refreshAvailability();
setInterval(refreshAvailability, 15000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshAvailability();
});
if (new URLSearchParams(window.location.search).get('checkin') === '1') checkinDialog.showModal();
