/*
  aparencia.js: aplica a cor e o tema escolhidos em Ajustes antes de desenhar a tela,
  para ela não piscar. Sem escolha guardada, o app começa em vinho, acompanhando o
  modo claro ou escuro do iPhone.

  Fica num arquivo separado (e não dentro do index.html) por causa da trava de
  segurança: o app só aceita rodar código que venha dos próprios arquivos dele.
*/
(function () {
  var cor = 'vinho', tema = 'auto';
  try {
    var teste = /[?&]hoje=\d{4}-\d{2}-\d{2}(&|$)/.test(location.search);
    var guardada = JSON.parse(localStorage.getItem(teste ? 'metas-pessoais.teste.aparencia' : 'metas-pessoais.aparencia') || '{}') || {};
    if (/^(vinho|azul|verde|violeta)$/.test(guardada.cor)) cor = guardada.cor;
    if (/^(claro|escuro)$/.test(guardada.tema)) tema = guardada.tema;
  } catch (e) { /* fica no padrão */ }
  document.documentElement.setAttribute('data-cor', cor);
  if (tema !== 'auto') document.documentElement.setAttribute('data-tema', tema);
})();
