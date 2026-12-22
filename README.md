# Explosão Pixel — arena retrô online

> **Retrô leve, online rápido e sem frescura.**

Projeto brasileiro para jogar batalhas retrô com amigos em quase qualquer tela: celular, iPhone, PC, Android TV e Fire TV pelo navegador.

**Jogar no site:** https://8gustavo968-lang.github.io/super-bomberman-5-online-port/

## Como funciona

1. Abra o site.
2. Carregue **a sua própria ROM** do jogo compatível. O arquivo fica no seu navegador e não é enviado para o repositório.
3. Escolha como quer jogar:
   - **🎮 Offline:** até 4 controles no mesmo aparelho.
   - **🌐 Online:** crie uma sala pública ou privada e chame a galera.
   - **📺 Modo TV:** a TV mostra um código e o celular envia a tela do jogo para ela.

## Recursos

- 🌍 Salas públicas listadas para entrar com um toque
- 🔐 Salas privadas com código de 6 caracteres
- 👥 Até 5 jogadores na batalha + fila para quem chegar depois
- 💬 Bate-papo na sala, com frases rápidas para controle remoto
- 📺 Modo TV por espelho, sem precisar carregar ROM na TV
- 🎮 Mapeamento de teclas, controle físico, teclado e controle remoto
- 🕹️ Pré-mapeação de TV: setas, **OK** como ação principal e **Voltar** como B
- 🚀 Modo leve automático para aparelhos fracos, tablets e TVs
- 🎨 Filtros e proporção ajustáveis, sem cortar o jogo
- 🔊 Anunciador em português brasileiro
- 📱 Interface pensada para toque, mouse, teclado e D-pad

## Plataformas

| Plataforma | Como jogar |
|---|---|
| Android | Navegador ou app pessoal de testes |
| iPhone/iPad | Safari |
| PC | Chrome, Edge ou Firefox |
| Android TV / Aiwa | Navegador da TV ou app pessoal de testes |
| Fire TV | Navegador Silk; o Modo TV dispensa instalar APK |

## Criar uma sala em 3 toques

1. Toque em **🌐 ONLINE**.
2. Toque em **🏠 Criar sala**.
3. Escolha **🌍 Pública** para aparecer na lista ou **🔐 Privada** para gerar um código.

Para entrar, toque numa sala pública da lista ou use **🔑 Entrar com código**.

## Aviso importante

Este é um projeto de fã, sem afiliação com Konami ou Hudson. O site público **não distribui ROM**: cada jogador carrega a própria cópia do jogo. Não envie ROMs, códigos privados ou arquivos protegidos por direitos autorais para este repositório.

## Equipe

**Explosão Pixel** — retrô leve, online rápido e sem frescura.

## Servidor das salas

O site fica no **GitHub Pages** e o servidor das salas roda no **Render**
(plano Free), já ligado no site — é só abrir e jogar. No plano grátis, o
servidor dorme depois de 15 minutos sem uso e leva cerca de 1 minuto pra
acordar na primeira conexão; o site avisa e tenta de novo sozinho.

Para subir o seu próprio servidor: **New → Blueprint** no Render,
conecte este repositório e clique em **Apply** — o `render.yaml` já
configura tudo (web service Free, start `node server.js`, health check
em `/healthz`). Depois, cole o endereço do serviço no campo
**“Servidor da sala”** do site ou use `?server=https://seu-servidor.onrender.com`.

## Rodar no seu PC (opcional)

Com Node.js instalado, na pasta do repositório:

```bash
node server.js
```

Isso sobe só o servidor das salas (status em `http://localhost:8080`).
Teclado no jogo: Jogador 1 = setas + Z/X/A/S + Enter;
Jogador 2 = WASD + F/G/R/T + Espaço. Todo mundo na sala precisa
carregar a **mesma ROM**.

## Arquivos

| Arquivo       | Função                                              |
|---------------|-----------------------------------------------------|
| `index.html`  | Site (GitHub Pages) — cada um carrega a própria ROM |
| `server.js`   | Servidor das salas online (Render ou PC)            |
| `render.yaml` | Blueprint do Render (web service Free)              |
| `package.json`| Start do servidor (`node server.js`)                |
