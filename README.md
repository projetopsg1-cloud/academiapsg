# Academia Porto São Gabriel

Site para consultar a ocupação da academia e registrar check-ins. A capacidade é de quatro pessoas; os check-ins expiram automaticamente no horário escolhido e podem ser encerrados antes por meio do check-out no mesmo dispositivo. A confirmação do check-out aparece em uma tela separada. Quando a academia está lotada, o site mostra a previsão da próxima vaga com base no primeiro check-in a expirar; uma saída antecipada pode liberar a vaga antes. A disponibilidade é consultada a cada 15 segundos e ao retornar à página.

## Configuração

1. No [SQL Editor do projeto Supabase](https://supabase.com/dashboard/project/okgwawbgbtfgnnwwbrbd/sql/new), execute o conteúdo de [`supabase/schema.sql`](supabase/schema.sql). A chave publicável não permite criar o banco.
2. Execute `npm install` e `npm run dev`. Para gerar a versão de produção, use `npm run build` e publique a pasta `dist` em uma hospedagem estática com HTTPS.
3. No site já publicado, abra **Ver QR Code da academia**, baixe o código e coloque-o na academia. O QR aponta para o endereço em que foi gerado: um QR gerado em `localhost` não funcionará em outros dispositivos.

O projeto usa a URL e a chave publicável fornecidas. A chave publicável pode ficar no navegador; nunca inclua uma chave `service_role` no site.

Para publicar no GitHub Pages, selecione **GitHub Actions** como fonte em **Settings → Pages**. O fluxo em `.github/workflows/pages.yml` publica automaticamente alterações enviadas para `main` ou `master` com o caminho `/academiapsg/`.

## Privacidade e limitações

Não são coletados nomes ou apartamentos. A tabela é privada e somente as funções de consulta, check-in e saída são expostas; a capacidade é verificada de forma atômica no banco. O token de saída fica no armazenamento local do dispositivo. Se ele for apagado ou o usuário trocar de dispositivo, a vaga permanece ocupada até o fim do período escolhido.

O acesso é anônimo: o QR Code não comprova presença física nem restringe o uso a moradores, e pessoas podem criar check-ins em dispositivos diferentes. Antes de disponibilizar publicamente, considere autenticação dos moradores e proteção contra abuso. Os registros expirados permanecem no banco; configure uma política de retenção se necessário.
