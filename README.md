# Academia Porto São Gabriel

Site para consultar a ocupação da academia e registrar check-ins. A capacidade é de quatro pessoas; os check-ins expiram automaticamente no horário escolhido e podem ser encerrados antes por meio do check-out no mesmo dispositivo. A confirmação do check-out aparece em uma tela separada. Quando a academia está lotada, o site mostra a previsão da próxima vaga com base no primeiro check-in a expirar; uma saída antecipada pode liberar a vaga antes. A disponibilidade é consultada a cada 15 segundos e ao retornar à página.

## Configuração

1. No [SQL Editor do projeto Supabase](https://supabase.com/dashboard/project/okgwawbgbtfgnnwwbrbd/sql/new), execute [`supabase/schema.sql`](supabase/schema.sql) e depois [`supabase/migrations/202612040001_access_and_retention.sql`](supabase/migrations/202612040001_access_and_retention.sql). A chave publicável não permite criar o banco.
2. Execute `npm install` e `npm run dev`. Para gerar a versão de produção, use `npm run build` e publique a pasta `dist` em uma hospedagem estática com HTTPS.
3. Gere e instale o QR Code conforme as instruções abaixo.

O projeto usa a URL e a chave publicável fornecidas. A chave publicável pode ficar no navegador; nunca inclua uma chave `service_role` no site.

Para publicar no GitHub Pages, selecione **GitHub Actions** como fonte em **Settings → Pages**. O fluxo em `.github/workflows/pages.yml` publica automaticamente alterações enviadas para `main` ou `master` com o caminho `/academiapsg/`.

## QR Code da academia

A administração deve executar `select private.rotate_gym_qr_code();` no SQL Editor do Supabase, copiar o código retornado e inseri-lo em **Gerar QR Code da academia** no site publicado. Baixe o cartaz em PNG, imprima-o e coloque-o na academia. Não compartilhe o código ou o QR fora da academia. O QR aponta para o endereço em que foi gerado; um QR gerado em `localhost` não funcionará em outros dispositivos.

Cada execução dessa consulta troca o código e invalida os QR Codes anteriores. A função é privada, não acessível pela API pública, e o banco armazena somente o hash do código. Check-ins existentes continuam podendo fazer check-out após a rotação.

Para fazer check-in, toque em **Fazer check-in**, permita o acesso à câmera e aponte para o QR Code. Após a leitura, escolha o tempo e confirme. A câmera exige HTTPS (ou `localhost`) e permissão do navegador; também é possível abrir o QR Code com a câmera do celular.

## Privacidade e limitações

Não são coletados nomes ou apartamentos. A tabela é privada e somente as funções de consulta, check-in e saída são expostas; a capacidade é verificada de forma atômica no banco. O token de saída fica no armazenamento local do dispositivo. Se ele for apagado ou o usuário trocar de dispositivo, a vaga permanece ocupada até o fim do período escolhido.

O acesso é anônimo: o QR Code reduz o acesso remoto casual, mas pode ser fotografado ou compartilhado e não comprova presença física nem restringe o uso a moradores. Pessoas podem criar check-ins em dispositivos diferentes. Considere autenticação dos moradores e proteção contra abuso.

O `pg_cron` apaga diariamente os registros cujo horário previsto de término tenha ocorrido há mais de 90 dias. A vaga é liberada no término ou no check-out; a exclusão do registro ocorre posteriormente.
