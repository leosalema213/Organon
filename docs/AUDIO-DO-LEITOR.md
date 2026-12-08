# Som de fundo no leitor

- PDF e e-books usam `ReaderAudio` à esquerda de maximizar. O popup compartilhado mantém Esc, foco e clique fora. Fechá-lo mantém a reprodução; fechar o leitor, trocar de livro ou sair da área desmonta o controle e encerra o áudio.
- A sessão inicia parada, com ruído marrom selecionado e volume de 20%. Iniciar solicita o áudio por gesto do usuário; Pausar encerra os nós e libera o contexto. É possível iniciar novamente. Erros aparecem no painel e permitem nova tentativa.
- Três opções: Marrom, Branco e Binaural ajustável. Binaural aceita de 1 a 40 Hz, inclusive decimais, e altera a diferença entre os canais durante a reprodução. A frequência inicial é 7 Hz; a última frequência válida fica salva em `settings.readerAudioFrequency`, inclusive ao fechar o leitor/aplicativo. Valores inválidos não são salvos nem enviados ao áudio e não permitem iniciar; se já estiver tocando, mantém a última frequência válida e permite pausar.
- Binaural usa senoides de 200 Hz à esquerda e 200 + frequência escolhida à direita, iniciadas juntas em canais separados. Exige fones estéreo; não reproduz o arquivo do YouTube nem promete o mesmo timbre da referência. Ruídos são gerados localmente em buffer de oito segundos em loop; não há streaming ou acesso à rede.
- Trocar o preset durante a reprodução substitui o contexto anterior. Volume e frequência têm transição suave. O volume dos alertas do aplicativo é independente deste controle.
- Somente a frequência é persistida nas preferências pessoais, incluída no backup/importação e snapshot de sincronização. Perfis antigos ou valores inválidos recebem 7 Hz. Tipo de som, volume e reprodução continuam temporários; não há reprodução automática ao reabrir. Compartilhamento/permissões de livros permanecem iguais e não há alteração de schema remoto.

## Validação

`tests/reader-audio.test.js` cobre separação de canais e frequências, ruídos, volume, substituição, cancelamento e falha de inicialização. Não substitui escuta real com fones nem validação visual.

No aplicativo, conferir em PDF e e-book: abrir o painel, iniciar cada preset, ajustar para 10 Hz e alterar volume; fechar o painel e continuar lendo; reabrir, pausar e iniciar novamente. Esc deve fechar somente o painel quando aberto. Fechar o leitor e reabrir deve deixar o áudio parado. Definir 40 Hz, fechar e reabrir o aplicativo e selecionar Binaural ajustável: o campo deve mostrar 40 Hz. Conferir o volume em 0% e 100% nas extremidades da barra, o botão ao lado de maximizar em janela estreita e nos temas usados.
