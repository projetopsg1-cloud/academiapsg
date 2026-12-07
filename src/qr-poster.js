export function renderQrPoster(canvas, qrCanvas) {
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível criar a arte do QR Code.');

  ctx.fillStyle = '#f7f8f5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, 190);

  ctx.fillStyle = '#1f5141';
  ctx.fillRect(90, 48, 94, 94);
  ctx.save();
  ctx.translate(116, 95);
  ctx.transform(1, 0, -0.36, 1, 0, 0);
  ctx.fillStyle = '#e8e6d7';
  ctx.fillRect(0, -17, 10, 34);
  ctx.fillRect(18, -27, 10, 54);
  ctx.fillRect(36, -19, 10, 38);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#183d32';
  ctx.font = '700 31px Arial, sans-serif';
  ctx.fillText('PORTO SÃO GABRIEL', 210, 89);
  ctx.fillStyle = '#536d5d';
  ctx.font = '500 20px Arial, sans-serif';
  ctx.fillText('CONDOMÍNIO RESIDENCIAL', 210, 122);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#536d5d';
  ctx.font = '700 25px Arial, sans-serif';
  ctx.fillText('ACADEMIA  •  ACESSO DO MORADOR', 620, 270);
  ctx.fillStyle = '#203b32';
  ctx.font = '700 74px Arial, sans-serif';
  ctx.fillText('Seu treino', 620, 362);
  ctx.fillStyle = '#759680';
  ctx.font = 'italic 74px Georgia, serif';
  ctx.fillText('começa aqui.', 620, 445);
  ctx.fillStyle = '#536d5d';
  ctx.font = '30px Arial, sans-serif';
  ctx.fillText('Faça seu check-in na academia.', 620, 505);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(270, 550, 700, 700);
  ctx.drawImage(qrCanvas, 310, 590, 620, 620);
  ctx.fillStyle = '#315f42';
  ctx.font = '700 25px Arial, sans-serif';
  ctx.fillText('APONTE A CÂMERA PARA O CÓDIGO', 620, 1305);

  ctx.textAlign = 'left';
  ctx.font = '700 27px Arial, sans-serif';
  ctx.fillStyle = '#759680';
  ctx.fillText('01', 125, 1395);
  ctx.fillText('02', 125, 1460);
  ctx.fillText('03', 125, 1525);
  ctx.fillStyle = '#203b32';
  ctx.font = '30px Arial, sans-serif';
  ctx.fillText('Escaneie o QR Code com a câmera do celular.', 185, 1395);
  ctx.fillText('Acesse o link e escolha o tempo do treino.', 185, 1460);
  ctx.fillText('Confirme o check-in para começar.', 185, 1525);
  ctx.fillStyle = '#536d5d';
  ctx.font = '26px Arial, sans-serif';
  ctx.fillText('Se sair antes, faça o check-out no mesmo dispositivo.', 125, 1615);

  ctx.fillStyle = '#214d3d';
  ctx.fillRect(0, 1690, 1240, 64);
  ctx.fillStyle = '#eef7ef';
  ctx.textAlign = 'center';
  ctx.font = '700 20px Arial, sans-serif';
  ctx.fillText('UM ESPAÇO COMPARTILHADO É MELHOR QUANDO CUIDAMOS DELE JUNTOS.', 620, 1730);
}
