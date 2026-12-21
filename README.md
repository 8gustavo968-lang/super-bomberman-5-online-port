# 💣 Super Bomberman 5 Online Port

Site completo pra jogar **Super Bomberman 5** (SNES) no navegador — offline ou online (até 5 jogadores).

Feito com EmulatorJS (snes9x) + servidor Node puro (sem dependências).

---

## 🚀 Como rodar

### Opção 1 — No seu PC (recomendado pra multiplayer)

1. Instale o [Node.js LTS](https://nodejs.org/)
2. Baixe ou clone este repositório
3. Abra a pasta e rode:

```bash
# Windows: clique duas vezes em LIGAR-NO-PC.bat
# ou no terminal:
SITE_CODE=BOMBER5 PORT=8080 node server.js
```

4. Abra o endereço que aparecer (ex: `http://SEU-IP:8080`)
5. Digite o código de entrada (`BOMBER5` por padrão)

### Opção 2 — GitHub Pages (só offline)

O site funciona em modo offline direto no GitHub Pages.  
Multiplayer online **não funciona** no Pages (precisa do servidor Node).

### Opção 3 — Deploy grátis com multiplayer (Render / Railway / Fly.io)

1. Crie conta em [render.com](https://render.com) (grátis)
2. New → Web Service → conecte este repositório
3. Build: deixe vazio  
   Start Command: `node server.js`
4. Environment Variables:
   - `SITE_CODE` = o código que você quiser (ex: `BOMBER5`)
   - `PORT` = `10000` (ou o que o serviço indicar)
5. Deploy → pegue o link e compartilhe + o código

---

## 🎮 Como jogar

1. Abra o site e digite o **código do site**
2. Escolha:
   - **🎮 Modo Offline** → até 4 controles no mesmo aparelho
   - **🌐 Modo Online** → cria sala privada e passa o código de 6 letras
3. Controles físicos (Bluetooth/USB) funcionam automático
4. Teclado:
   - Jogador 1: Setas + Z/X/A/S + Enter
   - Jogador 2: WASD + F/G/R/T + Espaço
5. No celular tem botões na tela (botão 👆 Toque)

---

## ⚙️ Recursos

- Código de entrada privado
- Salas online até 5 jogadores + fila de espectadores
- Sincronização de estado (botão 🔄)
- Dublagem pt-BR (anunciador por cima do jogo)
- Filtros de vídeo (HD cores vivas, CRT, etc.)
- Save/Load de estado
- Mapeamento de controle por jogador

---

## Arquivos importantes

| Arquivo       | Função                          |
|---------------|---------------------------------|
| `index.html`  | Site + emulador                 |
| `server.js`   | Servidor privado + salas online |
| `rom.smc`     | A ROM do jogo                   |
| `data/`       | EmulatorJS + core snes9x        |

---

Feito pra relíquia 💣  
