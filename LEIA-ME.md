# Barra: uma barra de tarefas nova para o Windows 11

Uma barra de vidro no lugar da barra do Windows, do seu jeito. App oficial do Leve.

- **Vidro de verdade:** cinco estilos — vidro líquido (a borda entorta o fundo como uma lente, com um contorno colorido, no estilo do "liquid glass" da Apple), vidro claro, vidro escuro, colorido e sólido. Dá para mudar a cor do vidro, quanto de cor aparece, o desfoque, a refração e o brilho na borda.
- **Dois formatos:** barra inteira (de ponta a ponta, como a do Windows) ou doca flutuante (pílulas soltas, como a doca do Mac, com lupa nos ícones e sombra).
- **Apps:** os apps fixados e as janelas abertas, com o ícone do próprio programa. Clique para abrir, trazer para a frente ou minimizar. Com várias janelas do mesmo app, aparece uma lista. Botão do meio abre outra janela. Botão direito: fixar, tirar da barra, fechar. Arraste para mudar a ordem. Na primeira vez, a Barra copia os apps fixados da barra do Windows.
- **Tudo no lugar que você quiser:** cada item (Iniciar, Pesquisar, Visão de tarefas, Apps, relógio, volume, rede, bateria, ícones ocultos, área de trabalho, separador e os widgets) pode ir para a esquerda, o centro ou a direita, ou sair da barra. É só arrastar nas configurações.
- **Cantos do sistema:** relógio com calendário, volume (com a rodinha do mouse, painel com controle por app), rede, bateria (em notebooks), a setinha dos ícones ocultos e o botão de mostrar a área de trabalho.
- **Widgets (plugins):** música tocando (capa, nome e controles), processador e memória, clima (escolha a cidade), lixeira e visão de tarefas. Clique neles na barra para abrir um painel com detalhes.
- **Sai do caminho:** reserva o espaço embaixo da tela (as janelas maximizadas não ficam atrás dela) e some sozinha em jogos e vídeos em tela cheia.
- **A barra do Windows sempre volta:** ao desligar ou fechar a Barra, e também se ela travar ou for encerrada à força pelo Gerenciador de Tarefas (um "vigia" separado devolve a barra do Windows em menos de 1 segundo). Ao desinstalar, ela volta também.

## Como abrir as configurações

- Clique com o botão direito num espaço vazio da Barra ou no botão Iniciar → **Configurações da Barra**.
- Ou no ícone da Barra perto do relógio.
- Ou abra a Barra de novo pelo menu Iniciar.

Para voltar para a barra do Windows na hora: **Voltar agora** nas configurações, ou **Voltar para a barra do Windows** no ícone perto do relógio.

## Comandos do dia a dia

Abrir o app em modo de teste:

```powershell
npm start
```

Gerar o instalador (sai em `dist\Barra-Setup-<versão>.exe`):

```powershell
npm run dist
```

Regerar ícones e logo (só se mudar a lista em `scripts/build-icons.js`):

```powershell
npm run icons
```

## Publicar uma versão nova

1. Aumente a versão em `package.json` (por exemplo 1.0.1).
2. Faça o commit e crie a etiqueta: `git tag v1.0.1` e `git push --follow-tags`.
3. O GitHub monta o instalador sozinho e publica em Releases. Quem já tem a Barra recebe a atualização sozinho.

## Variáveis só para testes (modo de teste)

- `BARRA_NOHIDE=1`: mostra a Barra sem esconder a barra do Windows.
- `BARRA_QUIT_AFTER=<ms>`: fecha a Barra sozinha depois desse tempo.
- `BARRA_SHOT=<arquivo.png>` / `BARRA_SETTINGS_SHOT=<arquivo.png>`: tira um print da barra ou das configurações.
- `BARRA_DEBUG=<arquivo.txt>`: grava os erros das páginas nesse arquivo.
