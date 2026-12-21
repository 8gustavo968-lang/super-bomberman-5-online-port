# 💣 Super Bomberman 5 Online Port

Site pra jogar **Super Bomberman 5** (SNES) no navegador — offline ou online
(até 5 jogadores + fila de espectadores), com sala privada por código.

**Sem ROM no repositório:** cada jogador carrega a própria ROM do aparelho
(o arquivo fica só no navegador, nunca sobe pra lugar nenhum).

Feito com EmulatorJS (snes9x) + servidor Node puro (sem dependências).

---

## 🌐 Online pelo Render grátis (recomendado)

O site fica no **GitHub Pages** e o servidor das salas roda no **Render**
(plano Free). São dois passos únicos:

### 1. Subir o servidor no Render

1. Crie conta grátis em [render.com](https://render.com) (pode entrar com o GitHub)
2. Clique em **New → Blueprint**
3. Conecte este repositório (`super-bomberman-5-online-port`) e clique em **Apply**
   — o arquivo `render.yaml` já configura tudo: web service **Free**,
   start `node server.js`, health check em `/healthz`
4. Espere o deploy ficar **Live** e copie o endereço do serviço,
   algo como `https://super-bomberman-5-salas.onrender.com`

> Sem Blueprint também dá: **New → Web Service** → conecte o repo →
> plano **Free** → Build Command vazio → Start Command `node server.js`.
> Não precisa definir `PORT` (o Render manda sozinho) nem `SITE_CODE`.

### 2. Ligar o site ao servidor

Abra o site do GitHub Pages, entre em **🌐 MODO ONLINE** e cole o endereço
do Render no campo **“Servidor da sala”**. Ele fica salvo no aparelho.

Jeitos de já deixar pronto pra galera:

- Mandar o link do site com o servidor embutido:
  `https://8gustavo968-lang.github.io/super-bomberman-5-online-port/?server=https://super-bomberman-5-salas.onrender.com`
- Ou colar o endereço na constante `DEFAULT_SERVER` no começo do script do
  `index.html` e dar push.

### ⚠️ Plano grátis dorme

No Free, o servidor **dorme depois de 15 minutos sem ninguém usando** e leva
**cerca de 1 minuto pra acordar** na primeira conexão. O site já mostra
“Acordando o servidor…” e tenta de novo sozinho — é só esperar. Enquanto a
galera tá jogando, ele fica acordado. São 750 horas grátis por mês.

Abrir o endereço do servidor no navegador mostra a página de status e também
acorda ele.

---

## 🎮 Como jogar

1. Abra o site e escolha **sua ROM** (.smc, .sfc ou .zip)
2. Escolha:
   - **🎮 Modo Offline** → até 4 controles no mesmo aparelho
   - **🌐 Modo Online** → **🏠 Criar sala** (gera código de 6 caracteres) ou
     **🔑 Entrar** com o código que te passaram. Até 5 jogam; do 6º em
     diante fica na fila assistindo e assume quando alguém sair
3. No jogo, o dono escolhe o modo batalha com o número de jogadores da sala.
   Todo mundo precisa carregar a **mesma ROM**
4. Controles físicos (Bluetooth/USB) funcionam automático, com mapeamento
   manual nos ajustes. Teclado: Jogador 1 = setas + Z/X/A/S + Enter;
   Jogador 2 = WASD + F/G/R/T + Espaço. No celular tem botões na tela
5. Botão **🔄** sincroniza o estado com a sala se der alguma deriva

Sem endereço de servidor no campo, a sala online é **direta entre os
navegadores** (WebRTC): funciona, mas pode falhar em algumas redes e o dono
precisa deixar a aba aberta. Com o Render, funciona de qualquer rede.

---

## 🖥️ Rodar no seu PC (opcional)

Com Node.js instalado, na pasta do repositório:

```bash
node server.js
```

Isso sobe só o servidor das salas (status em `http://localhost:8080`).
Pra usar como servidor, cole `http://SEU-IP:8080` no campo do site —
só funciona pra quem estiver no mesmo Wi-Fi. (O `LIGAR-NO-PC.bat` é do
pacote privado antigo, com código de entrada.)

---

## ⚙️ Recursos

- Salas online até 5 jogadores + fila de espectadores, código de 6 caracteres
- Offline até 4 controles; celular, iPhone, PC e Android TV
- Gráfico tratado leve (HD cores vivas, Nítido, CRT), proporção ajustável
- Dublagem pt-BR (anunciador por cima do jogo, retransmitida pra sala)
- Salvar/carregar estado, mapeamento de controle por jogador

## Arquivos

| Arquivo       | Função                                             |
|---------------|----------------------------------------------------|
| `index.html`  | Site (GitHub Pages) — cada um carrega a própria ROM |
| `server.js`   | Servidor das salas online (Render ou PC)           |
| `render.yaml` | Blueprint do Render (web service Free)             |
| `package.json`| Start do servidor (`node server.js`)               |

Feito pra relíquia 💣
