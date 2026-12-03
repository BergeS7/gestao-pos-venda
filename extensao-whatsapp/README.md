# Extensão "RevisOn WhatsApp" (Chrome e Edge)

Faz o botão de WhatsApp do RevisOn abrir a conversa **na mesma aba do WhatsApp Web**, em vez de abrir uma aba nova a cada cliente.

> **Prefira o aplicativo WhatsApp para Windows**, se der para instalar: a conversa abre na hora, sem recarregar (opção "Aplicativo (recomendado)" no RevisOn). Esta extensão é a alternativa para quem precisa ficar no navegador.

**Por que precisa de extensão:** o WhatsApp Web, por segurança, não deixa nenhum site controlar a aba dele. Uma extensão do navegador consegue, porque enxerga as abas abertas.

## Como funciona

1. Deixe uma aba do **WhatsApp Web** aberta e logada.
2. No RevisOn, clique no botão do WhatsApp de um cliente. Em "Abrir WhatsApp no", a opção é **WhatsApp Web**, o padrão.
3. A extensão leva a aba do WhatsApp Web que já estava aberta para a conversa desse cliente e a traz para a frente. A aba nova que o clique abriria é fechada na hora.
4. Não havia aba do WhatsApp aberta? A primeira conversa abre numa aba nova, e as próximas reaproveitam essa aba.

A cada troca de cliente, o WhatsApp Web **recarrega** (2 a 4 segundos) e continua logado.

## Com o WhatsApp instalado como aplicativo do navegador (PWA)

O WhatsApp Web pode ser instalado pelo Chrome ou pelo Edge e abrir numa **janela própria**, como um programa. Isso é um PWA. Sozinho, o PWA não abre a conversa: o clique só traz a janela para a frente. Com a extensão, funciona assim:

1. Instale a extensão (veja abaixo). No RevisOn, deixe "Abrir WhatsApp no" em **WhatsApp Web**.
2. Cada clique leva **a janela do PWA** para a conversa do cliente e a traz para a frente.

Funciona dos dois jeitos da opção **"Abrir links compatíveis"** do PWA:

- **Ligada** (o clique vai direto para o PWA, mesmo com ele fechado): o navegador avisa a página do PWA de cada clique, e o script `conteudo-pwa.js` leva a janela para a conversa. Com o PWA fechado, ele abre já na conversa.
- **Desligada:** o clique abre uma aba no navegador; a extensão leva a janela do PWA para a conversa, se ela estiver aberta, e fecha essa aba. Com o PWA fechado, a conversa fica na aba do navegador. Se houver ao mesmo tempo o PWA e uma aba do WhatsApp Web abertos, **o PWA tem preferência**.

Onde fica a opção, caso precise mudar:
- **Chrome:** na janela do WhatsApp, menu **⋮** → **Informações do app** (ou **Configurações do app**) → **Abrir links compatíveis**.
- **Edge:** digite `edge://apps`, clique em **Detalhes** no WhatsApp → **Abrir links compatíveis**.

Se, com a opção ligada, o segundo clique ainda só trouxer a janela para a frente, **desligue a opção**: o jeito "desligada" não depende do aviso do navegador.

Como na aba, o PWA **recarrega** (2 a 4 segundos) a cada cliente e continua logado. O WhatsApp não deixa nenhum programa de fora abrir a conversa sem recarregar. O único jeito sem recarregar é o aplicativo WhatsApp para Windows.

## O que a extensão faz e não faz

- **Faz:** troca o endereço da aba do WhatsApp Web (ou da janela do PWA) quando o clique vem do RevisOn. O link do sistema leva a marca `origem=revison`; links de WhatsApp de outros sites seguem normais.
- **Não faz:** não lê, não envia e não guarda mensagens, contatos ou dados de clientes. Não mexe em nenhum outro site.
- **Permissões pedidas:** "abas" e "navegação", para achar a aba do WhatsApp e trocar o endereço dela, e acesso só a `web.whatsapp.com`, onde roda o pequeno script `conteudo-pwa.js`.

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
| `regras.js` | Regras puras: o link é do RevisOn? Qual aba reaproveitar? |
| `regras.test.js` | Testes das regras (`npm run test:extensao` na raiz do repositório) |
| `conteudo-pwa.js` | Roda na página do WhatsApp: recebe o clique que o navegador entrega direto ao PWA |
| `conteudo-pwa.test.js` | Testes do script da janela do PWA |
| `icones/` | Ícone do RevisOn em 16, 32, 48 e 128 px |
| `package.json` | Só para o Node rodar os testes; o navegador ignora |
