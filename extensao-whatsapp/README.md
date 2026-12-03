# Extensão "RevisOn WhatsApp" (Chrome e Edge)

Faz o botão de WhatsApp do RevisOn abrir a conversa **na mesma aba do WhatsApp Web**, em vez de abrir uma aba nova a cada cliente.

> **Atenção — funções internas do WhatsApp.** Para trocar de conversa **sem recarregar**, a extensão usa funções internas do WhatsApp Web (arquivo `pagina.js`). Isso foi uma escolha consciente da Maranhão Motos (2026-12-03), sabendo que:
> - essas funções não são públicas e **podem mudar a qualquer atualização do WhatsApp**. Quando isso acontecer, a extensão volta sozinha ao jeito antigo (a página recarrega a cada cliente) até alguém atualizar `pagina.js`;
> - usar funções internas vai contra os termos de uso do WhatsApp. A extensão só **abre** a conversa: não lê, não envia e não guarda nada.
>
> O caminho oficial, sem esse risco, é o aplicativo WhatsApp para Windows (opção "Aplicativo (recomendado)" no RevisOn).

**Por que precisa de extensão:** o WhatsApp Web, por segurança, não deixa nenhum site controlar a aba dele. Uma extensão do navegador consegue, porque enxerga as abas abertas.

## Como funciona

1. Deixe uma aba do **WhatsApp Web** aberta e logada.
2. No RevisOn, clique no botão do WhatsApp de um cliente. Em "Abrir WhatsApp no", a opção é **WhatsApp Web**, o padrão.
3. A extensão leva a aba do WhatsApp Web que já estava aberta para a conversa desse cliente e a traz para a frente. A aba nova que o clique abriria é fechada na hora.
4. Não havia aba do WhatsApp aberta? A primeira conversa abre numa aba nova, e as próximas reaproveitam essa aba.

A troca de cliente é **na hora, sem recarregar**. Se o número não tiver WhatsApp, ou se o WhatsApp tiver mudado por dentro, a extensão usa o jeito antigo: a página recarrega (2 a 4 segundos), continua logada e o próprio WhatsApp mostra o aviso, se houver.

## Com o WhatsApp instalado como aplicativo do navegador (PWA)

O WhatsApp Web pode ser instalado pelo Chrome ou pelo Edge e abrir numa **janela própria**, como um programa. Isso é um PWA. Sozinho, o PWA não abre a conversa: o clique só traz a janela para a frente. Com a extensão, funciona assim:

1. Instale a extensão (veja abaixo) e deixe a **janela do WhatsApp (PWA) aberta** e logada.
2. Faça os links do WhatsApp abrirem **no navegador**, e não direto no PWA. Sem isso, o navegador entrega o clique direto ao PWA, a extensão não fica sabendo e o PWA só vem para a frente, sem trocar a conversa.
   - **Chrome:** na janela do WhatsApp, menu **⋮** → **Configurações do app** (ou digite `chrome://apps`, clique com o botão direito no WhatsApp → **Configurações do app**). Em **"Abertura de links compatíveis"**, marque **"Abrir no navegador Chrome"**.
   - **Edge:** digite `edge://apps`, clique em **Detalhes** no WhatsApp e desligue **Abrir links compatíveis**.
3. No RevisOn, deixe "Abrir WhatsApp no" em **WhatsApp Web**.
4. Cada clique leva **a janela do PWA** para a conversa do cliente e a traz para a frente. Uma aba pisca no navegador e é fechada na hora.

Se houver ao mesmo tempo o PWA e uma aba do WhatsApp Web abertos, **o PWA tem preferência**. Se o PWA estiver fechado, a conversa abre numa aba do navegador, como antes.

Como na aba, a conversa troca **sem recarregar** (com a mesma reserva: se falhar, recarrega).

## O que a extensão faz e não faz

- **Faz:** abre a conversa na aba do WhatsApp Web (ou na janela do PWA) quando o clique vem do RevisOn. O link do sistema leva a marca `origem=revison`; links de WhatsApp de outros sites seguem normais.
- **Não faz:** não lê, não envia e não guarda mensagens, contatos ou dados de clientes. Não mexe em nenhum outro site.
- **Permissões pedidas:** "abas" e "navegação", para achar a aba do WhatsApp; "scripting", para abrir a conversa dentro dela (`pagina.js`); e acesso só a `web.whatsapp.com`.

## Instalar (uma vez em cada computador)

> A extensão não está na loja do Chrome. É instalada a partir desta pasta, no "modo do desenvolvedor".

1. Copie a pasta `extensao-whatsapp` para o computador, por exemplo em `C:\RevisOn\extensao-whatsapp`. Não apague a pasta depois: o navegador usa os arquivos dela.
2. Abra o navegador:
   - **Chrome:** digite `chrome://extensions` na barra de endereço.
   - **Edge:** digite `edge://extensions`.
3. Ligue o **Modo do desenvolvedor**, no canto superior direito do Chrome ou no menu à esquerda do Edge.
4. Clique em **Carregar sem compactação** e escolha a pasta `extensao-whatsapp`.
5. A extensão "RevisOn WhatsApp" aparece na lista, com o ícone do botão de ligar vermelho.

**Para testar:** abra o WhatsApp Web e faça o login. No RevisOn, clique no WhatsApp de dois clientes seguidos: a conversa deve trocar na mesma aba.

**Para atualizar:** substitua os arquivos da pasta pelos novos e clique em **Recarregar** (seta circular) no cartão da extensão.

**Para remover:** clique em **Remover** no cartão da extensão.

## Arquivos

| Arquivo | O que é |
|---|---|
| `manifest.json` | Nome, versão, ícones e permissões (Manifest V3) |
| `servico.js` | Service worker: vigia o clique do RevisOn e reaproveita a aba |
| `regras.js` | Regras puras: o link é do RevisOn? Qual o número? Qual aba reaproveitar? |
| `pagina.js` | Roda dentro do WhatsApp Web: abre a conversa sem recarregar (funções internas) |
| `pagina.test.js` | Testes de `pagina.js` com um WhatsApp de mentira |
| `regras.test.js` | Testes das regras (`npm run test:extensao` na raiz do repositório) |
| `icones/` | Ícone do RevisOn em 16, 32, 48 e 128 px |
| `package.json` | Só para o Node rodar os testes; o navegador ignora |
