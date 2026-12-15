# Fiat Lux

Módulo para **Foundry VTT** que adiciona um botão no HUD do token para fazê-lo emitir luz. Basta um clique para acender ou apagar, sem abrir a configuração do token.

## Funcionalidades

- **Acender e apagar em um clique** pelo botão de lâmpada no HUD do token.
- **Vários tokens de uma vez**: com vários tokens selecionados, todos acendem ou apagam juntos.
- **A luz original volta ao apagar**: se o token já tinha uma luz configurada, ela é restaurada quando você apaga a do Fiat Lux.
- **Configuração por token**: cada token guarda seu próprio raio, cor e intensidade.
- **Escolha de cor fácil**:
  - campo HEX com uma amostra da cor atual;
  - roda de cores, que abre e fecha;
  - cores prontas (Tocha, Vela, Lampião, Fogo, Luar, Arcano, Fogo-fátuo, Sombrio, Infernal);
  - conta-gotas para pegar uma cor de qualquer lugar da tela.
- **Barra de intensidade da cor**, que controla quanto a cor tinge a luz.
- **Animação** opcional: tocha, pulsar ou chama.
- Interface em **português** e **inglês**.

## Instalação

No Foundry, vá em **Add-on Modules → Install Module** e cole este endereço no campo **Manifest URL**:

```
https://github.com/prmlimajr/fiat-lux/releases/latest/download/module.json
```

Depois ative o módulo no mundo, em **Game Settings → Manage Modules**.

**Compatibilidade:** Foundry VTT v12 ou mais recente, verificado até a v14.

## Como usar

| Ação | O que faz |
| --- | --- |
| **Clique** no botão de lâmpada | Acende ou apaga a luz do token |
| **Botão direito** no botão de lâmpada | Abre a janela de configuração da luz |

A janela de configuração tem:

- **Luz plena** e **Penumbra**: os raios, em unidades da cena (metros, pés etc.). A penumbra deve ser maior ou igual à luz plena.
- **Cor**: digite o HEX ou use a amostra, a roda de cores, as cores prontas ou o conta-gotas. Deixe o campo vazio para uma luz sem cor.
- **Intensidade da cor**: de 0% (sem tingir) a 100% (cor máxima).

E dois botões:

- **Acender** salva a configuração e acende a luz.
- **Salvar** só guarda a configuração. Se a luz já estiver acesa, ela é atualizada na hora.

> O conta-gotas funciona no aplicativo do Foundry, no Chrome e no Edge. No Firefox e no Safari o navegador não oferece esse recurso, então o botão não aparece.

## Configurações do módulo

Em **Game Settings → Configure Settings → Fiat Lux**:

| Configuração | Padrão | Descrição |
| --- | --- | --- |
| Luz plena padrão | 6 | Raio usado quando o token ainda não tem um próprio |
| Penumbra padrão | 12 | Raio de penumbra usado quando o token ainda não tem um próprio |
| Cor padrão | `#ffb347` | Cor da luz em HEX (vazio = sem cor) |
| Intensidade da cor padrão | 0,5 | Quanto a cor tinge a luz (0 a 1) |
| Animação | Tocha | Nenhuma, Tocha, Pulsar ou Chama |
| Jogadores podem usar | Sim | Se desativado, só o Mestre vê o botão |

Os jogadores só veem o botão nos tokens que controlam.

## API para macros

O módulo expõe funções em `game.modules.get("fiat-lux").api`:

```js
const api = game.modules.get("fiat-lux").api;
const token = canvas.tokens.controlled[0];

// Alterna a luz (acende se estiver apagada, apaga se estiver acesa)
await api.toggle(token);

// Força acender ou apagar
await api.toggle(token, { force: true });
await api.toggle(token, { force: false });

// Acende com uma configuração específica, só desta vez
await api.toggle(token, { force: true, config: { bright: 3, dim: 6, color: "#a8c8ff", alpha: 0.4 } });

// Salva a configuração no token (e acende, se `light: true`)
await api.setRadius(token, { bright: 9, dim: 18, color: "#ff6a2b", alpha: 0.6 }, { light: true });

// Verifica se o token está aceso
api.isLit(token.document);
```

Assim como o botão, `toggle` e `setRadius` também afetam os outros tokens selecionados que o usuário controla.

## Publicando uma nova versão

O workflow em `.github/workflows/release.yml` roda quando um Release é publicado no GitHub. Ele:

1. pega a versão da tag (`v1.2.0` vira `1.2.0`);
2. atualiza `version`, `manifest` e `download` no `module.json`;
3. empacota `module.json`, `scripts`, `styles` e `lang` em `module.zip`;
4. anexa `module.json` e `module.zip` ao Release.

Então basta criar um Release com uma tag no formato `vX.Y.Z`. Não é preciso editar a versão no `module.json` à mão.

## Autor

Paulo Lima
