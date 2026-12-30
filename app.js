/*
  app.js: desenha as telas e reage aos toques.
  As regras (datas, contas da semana, do mês e do ano) ficam em logica.js.
*/
(function () {
  'use strict';

  const L = window.Logica;

  // Modo de teste: abrir com ?hoje=2027-01-03 finge que hoje é esse dia
  // e usa uma gaveta de dados separada, para não misturar com os dados de verdade.
  const parametros = new URLSearchParams(location.search);
  L.definirHoje(parametros.get('hoje'));
  // O nome da gaveta é diferente do app "Metas 2027", para os dois nunca se misturarem.
  const GAVETA = L.hojeEhFixo() ? 'metas-pessoais.teste' : 'metas-pessoais';

  // ---------- Guardar e ler os dados no aparelho ----------

  let erroAoSalvar = false;

  let dadosIlegiveis = false; // vira true se o que estava guardado não pôde ser lido

  function carregar() {
    let texto = null;
    try {
      texto = localStorage.getItem(GAVETA);
      return L.completar(texto ? JSON.parse(texto) : null);
    } catch (e) {
      // Se os dados estiverem ilegíveis, guarda uma cópia antes de começar do zero.
      try { if (texto) localStorage.setItem(GAVETA + '.ilegivel', texto); } catch (e2) { /* sem espaço */ }
      dadosIlegiveis = !!texto;
      return L.estadoNovo();
    }
  }

  function salvar() {
    try {
      localStorage.setItem(GAVETA, JSON.stringify(estado));
      erroAoSalvar = false;
    } catch (e) {
      erroAoSalvar = true;
    }
  }

  let estado = carregar();

  // ---------- Aparência: cor do app e tema claro ou escuro ----------
  // Fica guardada à parte dos registros: é uma preferência deste aparelho e não entra no backup.

  const GAVETA_DA_APARENCIA = GAVETA + '.aparencia';

  // "tom" é o tom principal de cada cor, igual ao --a1 de estilo.css.
  const CORES = [
    { id: 'vinho', nome: 'Vinho', tom: [176, 47, 92] },
    { id: 'azul', nome: 'Azul', tom: [42, 99, 240] },
    { id: 'verde', nome: 'Verde', tom: [15, 132, 87] },
    { id: 'violeta', nome: 'Violeta', tom: [104, 70, 240] },
  ];
  const TEMAS = [
    { id: 'auto', nome: 'Automático' },
    { id: 'claro', nome: 'Claro' },
    { id: 'escuro', nome: 'Escuro' },
  ];

  function existeEm(lista, id) {
    return lista.some(function (x) { return x.id === id; });
  }

  function lerAparencia() {
    let guardada = {};
    try { guardada = JSON.parse(localStorage.getItem(GAVETA_DA_APARENCIA) || '{}') || {}; } catch (e) { /* fica no padrão */ }
    return {
      cor: existeEm(CORES, guardada.cor) ? guardada.cor : 'vinho',
      tema: existeEm(TEMAS, guardada.tema) ? guardada.tema : 'auto',
    };
  }

  const aparencia = lerAparencia();

  // A cor do alto do fundo, para a faixa do iPhone (hora e bateria) combinar com a tela.
  // Os números são os mesmos de estilo.css: --base, --tinta e --f1.
  function corDoAlto(escuro) {
    const tom = CORES.filter(function (c) { return c.id === aparencia.cor; })[0].tom;
    const base = escuro ? [8, 7, 12] : [245, 245, 249];
    const tinta = escuro ? 0.09 : 0.07;
    const faixa = escuro ? 0.58 : 0.34;
    return '#' + base.map(function (parte, i) {
      const comTinta = tom[i] * tinta + parte * (1 - tinta);
      return Math.round(tom[i] * faixa + comTinta * (1 - faixa)).toString(16).padStart(2, '0');
    }).join('');
  }

  function aplicarAparencia() {
    const raiz = document.documentElement;
    raiz.setAttribute('data-cor', aparencia.cor);
    if (aparencia.tema === 'auto') raiz.removeAttribute('data-tema');
    else raiz.setAttribute('data-tema', aparencia.tema);
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
      const escuro = aparencia.tema === 'auto' ? /dark/.test(meta.media) : aparencia.tema === 'escuro';
      meta.setAttribute('content', corDoAlto(escuro));
    });
  }

  function mudarAparencia(cor, tema) {
    if (existeEm(CORES, cor)) aparencia.cor = cor;
    if (existeEm(TEMAS, tema)) aparencia.tema = tema;
    try { localStorage.setItem(GAVETA_DA_APARENCIA, JSON.stringify(aparencia)); } catch (e) { /* vale só até fechar o app */ }
    aplicarAparencia();
  }

  aplicarAparencia();

  function anoPadrao() {
    return L.anoDe(L.hoje());
  }

  // O que está aberto na tela agora.
  const ui = {
    tela: 'hoje',
    dia: L.hoje(),
    semana: L.inicioSemana(L.hoje()),
    mes: L.mesDe(L.hoje()),
    ano: anoPadrao(),
    editando: null, // id da meta aberta em Ajustes
    apagando: null, // id da meta esperando o segundo toque para apagar
    planoAno: L.anoPadraoDoPlano(), // ano do plano que está aberto numa meta de número
    criando: false,
    nova: novaMetaEmBranco(), // o que já foi respondido no formulário de nova meta
    recadoMeta: null, // "Meta criada..."
    sonhoAberto: null, // id do sonho aberto na tela Sonhos
    sonhoApagando: null, // id do sonho esperando o segundo toque para apagar
    criandoSonho: false,
    novoSonho: sonhoEmBranco(),
    passoTexto: '', // passo que está sendo escrito
    recadoSonho: null, // "Parabéns..."
    resumoAberto: false, // resumo de domingo por cima da tela
    importando: null, // backup escolhido, esperando confirmação
    recado: null, // mensagem da área de backup: { texto, erro }
    hojeVisto: L.hoje(),
  };

  const GAVETA_DESFAZER = GAVETA + '.antes-de-importar';

  // ---------- Pequenas ajudas de texto ----------

  const LETRAS = ['', 'S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  const DIAS_CURTOS = ['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const formatoLongo = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  function diaLongo(chave) {
    return formatoLongo.format(L.data(chave)); // "sábado, 26 de dezembro"
  }

  function diaCurto(chave) {
    const d = L.data(chave);
    return d.getDate() + ' ' + MESES[d.getMonth()];
  }

  function diaComAno(chave) {
    const d = L.data(chave);
    return d.getDate() + ' de ' + MESES_LONGOS[d.getMonth()] + ' de ' + d.getFullYear();
  }

  function haQuantosDias(n) {
    return n === 0 ? 'hoje' : n === 1 ? 'ontem' : 'há ' + n + ' dias';
  }

  function nomeDoMes(mes) {
    return MESES_LONGOS[Number(mes.slice(5, 7)) - 1];
  }

  function mesLongo(mes) {
    return nomeDoMes(mes) + ' de ' + mes.slice(0, 4);
  }


  function esc(texto) {
    return String(texto).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function porcento(feito, alvo) {
    if (!alvo || feito <= 0) return 0;
    return Math.min(100, Math.round((feito / alvo) * 100));
  }

  function nomeDaSaude(id) {
    const s = L.SAUDES.filter(function (x) { return x.id === id; })[0];
    return s ? s.nome : '';
  }

  // Junta itens por saúde, na ordem das 5 saúdes.
  function porSaude(lista, pegaSaude) {
    return L.SAUDES.map(function (saude) {
      return {
        saude: saude,
        itens: lista.filter(function (x) {
          return (pegaSaude ? pegaSaude(x) : x.saude) === saude.id;
        }),
      };
    }).filter(function (grupo) {
      return grupo.itens.length > 0;
    });
  }

  function tituloSaude(saude) {
    return '<h3 class="saude s-' + saude.id + '">' + esc(saude.nome) + '</h3>';
  }

  const SETA_ESQ = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg>';
  const SETA_DIR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5L16 12l-6.5 6.5"/></svg>';
  const SETA_BAIXO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4L18 8"/></svg>';

  const ENGRENAGEM = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/>' +
    '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

  // No alto de toda tela: o nome da tela e o botão de Ajustes; embaixo, o título e as setas.
  function cabecalho(sobre, titulo, setas) {
    return '<div class="faixa"><p class="sobre">' + esc(sobre) + '</p>' +
      '<button type="button" class="engrenagem" data-aba="ajustes"' + (ui.tela === 'ajustes' ? ' aria-current="page"' : '') + '>' +
      ENGRENAGEM + '<span>Ajustes</span></button></div>' +
      '<header class="topo">' +
      '<div class="topo-texto"><h1>' + esc(titulo) + '</h1></div>' +
      (setas ? '' +
        '<button type="button" class="seta" ' + setas.atributo + '="-1" aria-label="' + setas.antes + '"' + (setas.comeco ? ' disabled' : '') + '>' + SETA_ESQ + '</button>' +
        '<button type="button" class="seta" ' + setas.atributo + '="1" aria-label="' + setas.depois + '"' + (setas.fim ? ' disabled' : '') + '>' + SETA_DIR + '</button>'
        : '') +
      '</header>' + avisos();
  }
  function avisos() {
    let html = '';
    if (L.hojeEhFixo()) {
      html += '<p class="teste">Modo de teste: fingindo que hoje é ' + esc(diaLongo(L.hoje())) + ' de ' + L.hoje().slice(0, 4) + '.</p>';
    }
    if (erroAoSalvar) {
      html += '<div class="cartao aviso"><p>Não consegui guardar a última alteração neste aparelho. Verifique se há espaço livre.</p></div>';
    }
    return html;
  }

  // Cartão que aparece numa tela enquanto ela não tem metas para mostrar.
  // "tipo" é a frequência que já vem escolhida ao tocar no botão.
  function cartaoVazio(titulo, texto, tipo, extra) {
    return '<div class="cartao vazio"><p><strong>' + esc(titulo) + '</strong>' + esc(texto) + '</p>' + (extra || '') +
      '<div class="botoes"><button type="button" class="botao" data-criar-primeira="' + tipo + '">' +
      (estado.metas.length ? 'Criar meta' : 'Criar minha primeira meta') + '</button></div></div>';
  }

  // As 5 saúdes, mostradas no convite da primeira abertura.
  function listaDasSaudes() {
    return '<ul class="saudes">' + L.SAUDES.map(function (s) {
      return '<li class="s-' + s.id + '">' + esc(s.nome) + '</li>';
    }).join('') + '</ul>';
  }

  // ---------- Tela Hoje ----------

  // Anel do placar: fecha conforme as metas do dia são marcadas.
  const VOLTA_DO_ANEL = 2 * Math.PI * 28;

  function anel(feito, total) {
    const falta = VOLTA_DO_ANEL * (1 - porcento(feito, total) / 100);
    return '<svg class="anel" viewBox="0 0 68 68" aria-hidden="true">' +
      '<circle class="trilha" cx="34" cy="34" r="28"/>' +
      (feito > 0 ? '<circle class="volta" cx="34" cy="34" r="28" transform="rotate(-90 34 34)"' +
        ' stroke-dasharray="' + VOLTA_DO_ANEL.toFixed(1) + '" stroke-dashoffset="' + falta.toFixed(1) + '"/>' : '') +
      '</svg>';
  }

  function itemMeta(meta, dia, extra) {
    const marcada = L.marcada(estado, dia, meta.id);
    return '<button type="button" class="item s-' + esc(meta.saude) + '" data-marcar="' + esc(meta.id) + '" aria-pressed="' + marcada + '">' +
      '<span class="caixa">' + CHECK + '</span>' +
      '<span class="rotulo"><span class="nome">' + esc(meta.nome) + '</span>' +
      (extra ? '<span class="extra">' + esc(extra) + '</span>' : '') +
      '</span></button>';
  }

  function gruposDeMetas(lista, dia, extraDe) {
    return porSaude(lista).map(function (grupo) {
      return tituloSaude(grupo.saude) +
        grupo.itens.map(function (meta) {
          return itemMeta(meta, dia, extraDe(meta));
        }).join('');
    }).join('');
  }

  // Lembrete mensal de backup e aviso de sugestões. Só aparecem no dia de hoje.
  function lembretesDeHoje() {
    let html = '';
    if (dadosIlegiveis) {
      html += '<div class="cartao lembrete"><p><strong>Não consegui ler os registros deste aparelho</strong>' +
        'Por isso o app abriu vazio. O que havia ficou guardado à parte, sem ser apagado. ' +
        'Se você tem um arquivo de backup, importe em Ajustes.</p>' +
        '<div class="botoes"><button type="button" class="botao sec" data-entendi-ilegivel>Entendi</button></div></div>';
    }
    const lembrete = L.lembreteDeBackup(estado);
    if (lembrete) {
      html += '<div class="cartao lembrete"><p><strong>Backup do mês</strong>' +
        (lembrete.ultimo
          ? 'O último backup foi ' + haQuantosDias(lembrete.dias) + '.'
          : 'Você ainda não fez nenhum backup.') +
        ' Leva alguns segundos e protege seus registros.</p>' +
        '<div class="botoes">' +
          '<button type="button" class="botao" data-exportar>Fazer backup agora</button>' +
          '<button type="button" class="botao sec" data-adiar-backup>Agora não</button>' +
        '</div></div>';
    }
    const sugestoes = L.sugestoes(estado).length;
    if (sugestoes) {
      html += '<div class="cartao aviso"><p>' +
        (sugestoes === 1 ? 'Há 1 sugestão de ajuste de alvo.' : 'Há ' + sugestoes + ' sugestões de ajuste de alvo.') +
        '</p><button type="button" class="botao sec" data-ver-sugestoes>Ver</button></div>';
    }
    return html;
  }

  // O que a tela Hoje mostra quando não há nada para marcar no dia.
  function hojeVazio() {
    if (!estado.metas.length) {
      return cartaoVazio('Comece criando suas metas',
        'O app vem sem nenhuma meta: você escolhe as suas, dentro das 5 saúdes.', 'diaria', listaDasSaudes());
    }
    return cartaoVazio('Nada para marcar neste dia',
      'Aqui aparecem as metas de todo dia e as de algumas vezes por semana. As do mês e do ano ficam nas telas Mês e Ano.', 'diaria');
  }

  function telaHoje() {
    const hoje = L.hoje();
    const dia = ui.dia;
    const ehHoje = dia === hoje;
    const semanaDoDia = L.inicioSemana(dia);
    const naSemanaAtual = semanaDoDia === L.inicioSemana(hoje);
    const metas = L.metasDoDia(estado, dia);
    const progresso = L.progressoDia(estado, dia);

    const tira = L.diasDaSemana(dia).map(function (c) {
      const p = L.progressoDia(estado, c);
      const futuro = c > hoje;
      return '<button type="button" class="dia' + (c === hoje ? ' eh-hoje' : '') + '" data-dia="' + c + '"' +
        ' aria-pressed="' + (c === dia) + '"' + (futuro ? ' disabled' : '') +
        ' aria-label="' + esc(diaLongo(c)) + '">' +
        '<span class="letra">' + LETRAS[L.diaSemana(c)] + '</span>' +
        '<span class="numero">' + L.data(c).getDate() + '</span>' +
        '<span class="mini"><i style="width:' + (futuro ? 0 : porcento(p.feito, p.total)) + '%"></i></span>' +
        '</button>';
    }).join('');

    const diarias = gruposDeMetas(metas.diarias, dia, function () { return ''; });

    const semanais = gruposDeMetas(metas.semanais, dia, function (meta) {
      const feito = L.feitosNaSemana(estado, meta.id, semanaDoDia);
      const alvo = L.alvoNaSemana(meta, semanaDoDia);
      return feito + ' de ' + alvo + ' nesta semana' + (feito >= alvo ? ' · alvo alcançado' : '');
    });

    return cabecalho(ehHoje ? 'Hoje' : 'Corrigindo outro dia', diaLongo(dia), {
      atributo: 'data-mover-dia', antes: 'Semana anterior', depois: 'Semana seguinte', fim: naSemanaAtual,
    }) +
      '<div class="tira">' + tira + '</div>' +
      (ehHoje ? lembretesDeHoje() :
        '<div class="cartao aviso"><p>O que você marcar aqui vale para ' + esc(diaLongo(dia)) + '.</p>' +
        '<button type="button" class="botao" data-voltar-hoje>Voltar para hoje</button></div>') +
      (progresso.total ? '<div class="cartao placar">' + anel(progresso.feito, progresso.total) +
        '<p class="placar-texto"><b>' + progresso.feito + ' de ' + progresso.total + '</b><span>' +
        (progresso.total === 1 ? 'meta do dia' : 'metas do dia') + '</span></p>' +
      '</div>' : '') +
      (diarias ? '<h2>Metas do dia</h2>' + diarias : '') +
      (semanais ? '<h2>Metas da semana</h2><p class="dica">Toque no dia em que aconteceu.</p>' + semanais : '') +
      (diarias || semanais ? '' : hojeVazio());
  }

  // ---------- Tela Semana ----------

  // Ex.: "anterior 3 · ▼ −1". A explicação fica uma vez só, no alto da tela.
  function textoComparacao(feito, anterior) {
    if (anterior === null) return '';
    const diferenca = feito - anterior;
    let sinal = '= igual';
    if (diferenca > 0) sinal = '▲ +' + diferenca;
    if (diferenca < 0) sinal = '▼ −' + Math.abs(diferenca);
    return 'anterior ' + anterior + ' · <b>' + sinal + '</b>';
  }

  function linhaSemana(linha) {
    const bolinhas = linha.dias.map(function (d) {
      let classe = 'bolinha';
      if (d.feito) classe += ' feito';
      else if (!d.vale) classe += ' fora';
      else if (d.futuro) classe += ' futuro';
      return '<span class="' + classe + '">' + (d.vale || d.feito ? LETRAS[L.diaSemana(d.chave)] : '·') + '</span>';
    }).join('');

    const feitosTexto = linha.dias.filter(function (d) { return d.feito; }).map(function (d) {
      return DIAS_CURTOS[L.diaSemana(d.chave)];
    }).join(', ');

    return '<div class="cartao s-' + esc(linha.meta.saude) + '">' +
      '<div class="linha-topo"><span class="nome">' + esc(linha.meta.nome) + '</span>' +
      '<span class="conta"><b>' + linha.feito + '</b> de ' + linha.alvo + (linha.noAlvo ? ' <span class="ok">✓</span>' : '') + '</span></div>' +
      '<div class="barra"><i style="width:' + porcento(linha.feito, linha.alvo) + '%"></i></div>' +
      '<div class="linha-base">' +
        '<span class="bolinhas" role="img" aria-label="Dias feitos: ' + (feitosTexto || 'nenhum') + '">' + bolinhas + '</span>' +
        '<span class="comp">' + textoComparacao(linha.feito, linha.anterior) + '</span>' +
      '</div></div>';
  }

  function telaSemana() {
    const resumo = L.resumoSemana(estado, ui.semana);
    const semanaAtual = L.inicioSemana(L.hoje());
    let sobre = 'Semana';
    if (resumo.inicio === semanaAtual) sobre = 'Esta semana';
    else if (resumo.inicio === L.somaDias(semanaAtual, -7)) sobre = 'Semana passada';

    let situacao = '';
    if (resumo.emAndamento) {
      situacao = resumo.diasRestantes === 0 ? 'Hoje é o último dia desta semana.'
        : resumo.diasRestantes === 1 ? 'Ainda falta 1 dia nesta semana.'
        : 'Ainda faltam ' + resumo.diasRestantes + ' dias nesta semana.';
    }

    let comparando = 'Ainda não há semana anterior para comparar.';
    if (resumo.temAnterior) {
      comparando = resumo.emAndamento && resumo.diasComparados < 7
        ? 'As setas comparam com a semana anterior até ' + DIAS_CURTOS[resumo.diasComparados] + '.'
        : 'As setas comparam com a semana anterior inteira.';
    }

    const lista = porSaude(resumo.linhas, function (linha) { return linha.meta.saude; }).map(function (grupo) {
      return tituloSaude(grupo.saude) + grupo.itens.map(linhaSemana).join('');
    }).join('');

    if (!resumo.linhas.length) {
      return cabecalho(sobre, diaCurto(resumo.inicio) + ' – ' + diaCurto(resumo.fim), {
        atributo: 'data-mover-semana', antes: 'Semana anterior', depois: 'Semana seguinte', fim: resumo.inicio >= semanaAtual,
      }) + (estado.metas.length
        ? cartaoVazio('Nenhuma meta nesta semana', 'Aqui aparecem as metas de todo dia e as de algumas vezes por semana, com o feito e o alvo.', 'semanal')
        : cartaoVazio('Sua semana aparece aqui', 'Quando você criar metas de todo dia ou de algumas vezes por semana, esta tela mostra o feito, o alvo e a comparação com a semana anterior.', 'semanal'));
    }

    return cabecalho(sobre, diaCurto(resumo.inicio) + ' – ' + diaCurto(resumo.fim), {
      atributo: 'data-mover-semana', antes: 'Semana anterior', depois: 'Semana seguinte', fim: resumo.inicio >= semanaAtual,
    }) +
      '<div class="cartao resumo">' +
        '<p class="grande"><b>' + resumo.noAlvo + '</b> de ' + resumo.linhas.length + ' metas no alvo</p>' +
        (situacao ? '<p class="pequeno">' + situacao + '</p>' : '') +
        '<p class="pequeno">' + comparando + '</p>' +
      '</div>' +
      (resumo.emAndamento ? cartoesDeSugestao() : '') +
      lista;
  }

  // Sugestões de alvo menor, depois de duas semanas seguidas abaixo do alvo.
  function cartoesDeSugestao() {
    const sugestoes = L.sugestoes(estado);
    if (!sugestoes.length) return '';
    return '<h2 id="sugestoes">Sugestões</h2>' +
      '<p class="dica">São só ideias. O alvo pode subir de novo quando você quiser.</p>' +
      sugestoes.map(function (s) {
        return '<div class="cartao sugestao s-' + esc(s.meta.saude) + '">' +
          '<p><strong>' + esc(s.meta.nome) + '</strong>' +
          'Nas duas últimas semanas ficou em ' + s.feitos[0] + ' e ' + s.feitos[1] + ' de ' + s.alvo + '. ' +
          'Se o alvo estiver alto para este momento, pode ser ' + s.sugerido + ' por semana por enquanto.</p>' +
          '<div class="botoes">' +
            '<button type="button" class="botao" data-aceitar-sugestao="' + esc(s.meta.id) + '" data-novo="' + s.sugerido + '">Mudar para ' + s.sugerido + '</button>' +
            '<button type="button" class="botao sec" data-manter-alvo="' + esc(s.meta.id) + '">Manter ' + s.alvo + '</button>' +
          '</div></div>';
      }).join('');
  }

  // ---------- Resumo de domingo ----------

  // No resumo de domingo, o sonho que tem preço mostra quanto falta e quanto guardar por mês.
  function contaNoResumo(l) {
    const c = l.conta;
    if (!c) return '';
    if (c.chegou) return ' Você já tem o valor.';
    let texto = ' Falta ' + dinheiro(c.falta) + '.';
    if (c.semRender) {
      texto += ' Para chegar em ' + mesLongo(L.mesDe(l.sonho.ate)) + ': ' + dinheiro(c.semRender.porMes) + ' por mês';
      if (c.rendendo) {
        texto += c.rendendo.sozinho ? ' sem render; rendendo ' + numero(c.taxa) + '% ao ano, o que você já tem chega lá'
          : ', ou ' + dinheiro(c.rendendo.porMes) + ' rendendo ' + numero(c.taxa) + '% ao ano';
      }
      texto += '.';
    }
    return esc(texto);
  }

  function telaResumoDeDomingo() {
    const resumo = L.resumoSemana(estado, L.hoje());
    const alcance = L.aoAlcanceHoje(estado);
    const sugestoes = L.sugestoes(estado).length;
    const sonho = L.sonhoDaSemana(estado);

    const grupos = porSaude(resumo.linhas, function (l) { return l.meta.saude; }).map(function (grupo) {
      const linhas = grupo.itens.map(function (l) {
        return '<div class="resumo-linha"><span class="nome">' + esc(l.meta.nome) + '</span>' +
          '<span class="conta"><b>' + l.feito + '</b> de ' + l.alvo + (l.noAlvo ? ' <span class="ok">✓</span>' : '') + '</span></div>';
      }).join('');

      return tituloSaude(grupo.saude) + '<div class="cartao s-' + grupo.saude.id + '">' + linhas + '</div>';
    }).join('');

    return '<div class="folha" role="dialog" aria-modal="true" aria-labelledby="titulo-resumo">' +
      '<header class="topo"><div class="topo-texto"><p class="sobre">Resumo da semana</p>' +
      '<h1 id="titulo-resumo" tabindex="-1">' + diaCurto(resumo.inicio) + ' – ' + diaCurto(resumo.fim) + '</h1></div></header>' +
      '<div class="cartao resumo">' +
        '<p class="grande"><b>' + resumo.noAlvo + '</b> de ' + resumo.linhas.length + ' metas no alvo</p>' +
        (L.semanaFechada(estado, L.hoje()) ? '<p class="festa-linha">Semana fechada: tudo no alvo. Parabéns!</p>' :
        '<p class="pequeno">Hoje ainda conta: o que você marcar entra nesta semana.</p>') +
        (alcance.length ? '<p class="pequeno">Falta só 1 para o alvo em: ' +
          esc(alcance.map(function (l) { return l.meta.nome; }).join(', ')) + '.</p>' : '') +
        (sugestoes ? '<p class="pequeno">' + (sugestoes === 1 ? 'Há 1 sugestão' : 'Há ' + sugestoes + ' sugestões') +
          ' de ajuste de alvo na tela Semana.</p>' : '') +
        (sonho ? '<p class="pequeno">Seu sonho: <b>' + esc(sonho.sonho.nome) + '</b> (' + tempoQueFalta(sonho.tempo) + ').' +
          contaNoResumo(sonho) + '</p>' : '') +
      '</div>' +
      grupos +
      '<div class="folha-botoes">' +
        '<button type="button" class="botao" data-fechar-resumo="hoje">Marcar o dia de hoje</button>' +
        '<button type="button" class="botao sec" data-fechar-resumo="semana">Ver a semana completa</button>' +
      '</div></div>';
  }

  // ---------- Números com unidade (metas do tipo "número do mês") ----------

  const formatoDinheiro = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  function numero(n) {
    return n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  }

  function arredondar(n) {
    return Math.round(n * 100) / 100;
  }

  // O número com a unidade que a pessoa escolheu: R$ na frente, kg atrás, ou só o número.
  function valorComUnidade(meta, n) {
    if (meta.unidade === 'R$') return formatoDinheiro.format(n).replace(/\u00a0/g, ' ');
    return numero(n) + (meta.unidade ? ' ' + meta.unidade : '');
  }

  function textoDoAlvoNumero(meta, alvo) {
    return (meta.sentido === 'max' ? 'no máximo ' : 'pelo menos ') + valorComUnidade(meta, alvo);
  }

  // A caixa onde se digita um valor, com a unidade ao lado.
  function campoDeValor(unidade, atributos, valor, descricao) {
    let texto = '';
    if (typeof valor === 'number') {
      texto = unidade === 'R$' ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : numero(valor);
    } else if (typeof valor === 'string') {
      texto = valor;
    }
    return '<span class="entrada">' +
      (unidade === 'R$' ? '<span class="un">R$</span>' : '') +
      '<input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" ' + atributos +
      ' value="' + esc(texto) + '" placeholder="' + (unidade === 'R$' ? '0,00' : '0') + '" aria-label="' + esc(descricao) + '">' +
      (unidade && unidade !== 'R$' ? '<span class="un">' + esc(unidade) + '</span>' : '') +
      '</span>';
  }

  // ---------- Tela Mês ----------

  function telaMes() {
    const r = L.resumoMes(estado, ui.mes);
    const mesAtual = L.mesDe(L.hoje());

    // Metas contadas no mês: botões de menos e mais.
    const itens = r.contagens.map(function (c) {
      return {
        saude: c.meta.saude,
        html: '<div class="cartao linha-conta s-' + esc(c.meta.saude) + '">' +
          '<div class="rotulo"><span class="nome">' + esc(c.meta.nome) + '</span>' +
          '<span class="extra">' + c.feito + ' de ' + c.alvo + ' neste mês' + (c.noAlvo ? ' <span class="ok">✓</span>' : '') + '</span></div>' +
          '<div class="passo">' +
            '<button type="button" data-contar="' + esc(c.meta.id) + '" data-delta="-1" aria-label="Tirar um de ' + esc(c.meta.nome) + '"' + (c.feito ? '' : ' disabled') + '>−</button>' +
            '<b>' + c.feito + '</b>' +
            '<button type="button" data-contar="' + esc(c.meta.id) + '" data-delta="1" aria-label="Somar um em ' + esc(c.meta.nome) + '">+</button>' +
          '</div></div>',
      };
    });

    // Números do mês: um valor digitado, comparado com o alvo e com o registro anterior.
    r.numeros.forEach(function (n) {
      const meta = n.meta;
      const partes = [];
      if (n.alvo !== null) {
        let texto = (n.doPlano ? 'Meta do mês: ' : 'Alvo: ') + textoDoAlvoNumero(meta, n.alvo);
        if (n.noAlvo === true) texto += ' (alcançado ✓)';
        if (n.noAlvo === false) {
          const diferenca = valorComUnidade(meta, arredondar(Math.abs(n.alvo - n.valor)));
          texto += meta.sentido === 'max' ? ' (' + diferenca + ' acima)' : ' (faltam ' + diferenca + ')';
        }
        partes.push(texto);
      }
      if (n.anterior) {
        let texto = 'Registro anterior: ' + valorComUnidade(meta, n.anterior.valor) + ' (' + nomeDoMes(n.anterior.mes) + ')';
        if (n.valor !== null) {
          const d = arredondar(n.valor - n.anterior.valor);
          texto += d > 0 ? ', subiu ' + valorComUnidade(meta, d) : d < 0 ? ', baixou ' + valorComUnidade(meta, -d) : ', igual';
        }
        partes.push(texto);
      } else if (n.partida !== null) {
        // Ainda sem registro: mostra de onde o plano do ano começou.
        partes.push('Ponto de partida: ' + valorComUnidade(meta, n.partida));
      }
      itens.push({
        saude: meta.saude,
        html: '<label class="cartao campo s-' + esc(meta.saude) + '"><span class="nome">' + esc(meta.nome) + '</span>' +
          campoDeValor(meta.unidade, 'data-numero-mes="' + esc(meta.id) + '"', n.valor, meta.nome + ' em ' + mesLongo(ui.mes)) +
          '<span class="dica">' + esc(partes.join(' · ')) + '</span></label>',
      });
    });

    const lista = porSaude(itens).map(function (grupo) {
      return tituloSaude(grupo.saude) + grupo.itens.map(function (i) { return i.html; }).join('');
    }).join('');

    return cabecalho(ui.mes === mesAtual ? 'Este mês' : 'Mês', mesLongo(ui.mes), {
      atributo: 'data-mover-mes', antes: 'Mês anterior', depois: 'Mês seguinte', fim: ui.mes >= mesAtual,
    }) +
      (ui.mes === mesAtual ? '' :
        '<div class="cartao aviso"><p>O que você registrar aqui vale para ' + esc(mesLongo(ui.mes)) + '.</p>' +
        '<button type="button" class="botao" data-voltar-mes>Voltar para este mês</button></div>') +
      (lista || cartaoVazio('Nenhuma meta do mês ainda', 'Aqui ficam as metas contadas por mês e os números que você digita uma vez por mês.', 'mensal'));
  }

  // ---------- Tela Ano ----------

  // Cada toque em "Registrar hoje" guarda a data de hoje.
  function linhaAno(l, anoAberto) {
    const datas = l.datas.length ? 'Registros: ' + l.datas.map(diaCurto).join(', ') + '.' : 'Nenhum registro neste ano.';
    return '<div class="cartao s-' + esc(l.meta.saude) + '">' +
      '<div class="linha-topo"><span class="nome">' + esc(l.meta.nome) + '</span>' +
      '<span class="conta"><b>' + l.feito + '</b>' + (l.alvo > 0 ? ' de ' + l.alvo : '') +
      (l.noAlvo ? ' <span class="ok">✓</span>' : '') + '</span></div>' +
      (l.alvo > 0 ? '<div class="barra"><i style="width:' + porcento(l.feito, l.alvo) + '%"></i></div>' : '') +
      '<p class="pequeno">' + esc(datas) + '</p>' +
      '<div class="botoes">' +
        '<button type="button" class="botao" data-registrar="' + esc(l.meta.id) + '"' + (anoAberto ? '' : ' disabled') + '>+ Registrar hoje</button>' +
        '<button type="button" class="botao sec" data-desfazer="' + esc(l.meta.id) + '"' + (l.datas.length ? '' : ' disabled') + '>Desfazer o último</button>' +
      '</div></div>';
  }

  // Um número do mês visto no ano: a soma dos meses ou o último valor, como a pessoa escolheu.
  function linhaNumeroAno(n) {
    const meta = n.meta;
    const soma = meta.noAno === 'soma';
    const textos = [];
    if (!n.ultimo) {
      textos.push('Ainda sem registro neste ano. Você digita o valor na tela Mês.');
    } else if (soma) {
      textos.push(n.registros.length === 1 ? 'Soma de 1 mês registrado.' : 'Soma de ' + n.registros.length + ' meses registrados.');
    } else {
      let texto = 'Último registro: ' + nomeDoMes(n.ultimo.mes) + '.';
      if (n.primeiro.mes !== n.ultimo.mes) {
        const d = arredondar(n.ultimo.valor - n.primeiro.valor);
        texto += ' Desde ' + nomeDoMes(n.primeiro.mes) + ': ' +
          (d > 0 ? 'subiu ' + valorComUnidade(meta, d) : d < 0 ? 'baixou ' + valorComUnidade(meta, -d) : 'igual') + '.';
      }
      textos.push(texto);
    }
    // O plano do ano, se a pessoa montou um para este ano.
    const plano = L.resumoDoPlano(meta, ui.ano);
    if (!plano.soma && plano.temSugestao) {
      let texto = 'Plano do ano: de ' + valorComUnidade(meta, plano.partida) + ' para ' + valorComUnidade(meta, plano.chegada) + ' em dezembro.';
      if (n.ultimo) {
        const d = arredondar(n.ultimo.valor - plano.partida);
        texto += ' Até agora: ' + (d > 0 ? 'subiu ' + valorComUnidade(meta, d) : d < 0 ? 'baixou ' + valorComUnidade(meta, -d) : 'igual ao ponto de partida') + '.';
      }
      textos.push(texto);
    } else if (plano.soma && plano.total !== null) {
      textos.push('Meta do ano: ' + valorComUnidade(meta, plano.total) + ', somando a meta de cada mês.');
    }
    if (n.registros.length > 1) {
      textos.push(n.registros.map(function (reg) {
        return MESES[Number(reg.mes.slice(5, 7)) - 1] + ' ' + numero(reg.valor);
      }).join(' · '));
    }
    return '<div class="cartao s-' + esc(meta.saude) + '">' +
      '<div class="linha-topo"><span class="nome">' + esc(meta.nome) + '</span>' +
      '<span class="conta"><b>' + (n.ultimo ? esc(valorComUnidade(meta, soma ? n.soma : n.ultimo.valor)) : '—') + '</b></span></div>' +
      textos.map(function (texto) { return '<p class="pequeno">' + esc(texto) + '</p>'; }).join('') +
      '</div>';
  }

  function telaAno() {
    const r = L.resumoAno(estado, ui.ano);
    const anoAberto = ui.ano === anoPadrao();

    const itens = r.linhas.map(function (l) {
      return { saude: l.meta.saude, html: linhaAno(l, anoAberto) };
    }).concat(r.numeros.map(function (n) {
      return { saude: n.meta.saude, html: linhaNumeroAno(n) };
    }));

    const lista = porSaude(itens).map(function (grupo) {
      return tituloSaude(grupo.saude) + grupo.itens.map(function (i) { return i.html; }).join('');
    }).join('');

    const aviso = anoAberto || !lista ? '' :
      '<div class="cartao aviso"><p>Este ano já terminou. Dá para consultar e desfazer registros, mas não criar novos.</p></div>';

    return cabecalho('Ano', String(ui.ano), {
      atributo: 'data-mover-ano', antes: 'Ano anterior', depois: 'Ano seguinte', fim: anoAberto,
      comeco: ui.ano <= L.primeiroAno(estado), // não existe ano antes de o app começar a ser usado
    }) + aviso +
      (lista || cartaoVazio('Nenhuma meta do ano ainda', 'Aqui ficam as metas contadas no ano inteiro e o resumo dos números do mês.', 'anual'));
  }

  // ---------- Escolhas dos formulários ----------

  // Botões das 5 saúdes. "atributo" diz quem recebe a escolha (meta nova, meta existente, sonho...).
  function pilulasDeSaude(atributo, escolhida, comNenhuma) {
    return '<div class="pilulas">' + L.SAUDES.map(function (s) {
      return '<button type="button" class="pilula s-' + s.id + '" ' + atributo + ' data-saude="' + s.id + '" aria-pressed="' + (s.id === escolhida) + '">' + esc(s.nome) + '</button>';
    }).join('') +
      (comNenhuma ? '<button type="button" class="pilula s-neutra" ' + atributo + ' data-saude="" aria-pressed="' + !escolhida + '">Nenhuma</button>' : '') +
      '</div>';
  }

  // Fila de botões em que só um fica ligado. "lista" tem { id, nome }.
  function fichas(lista, atributo, escolhido) {
    return '<div class="chips palavras">' + lista.map(function (o) {
      return '<button type="button" class="chip" ' + atributo + ' data-valor="' + esc(o.id) + '" aria-pressed="' + (o.id === escolhido) + '">' + esc(o.nome) + '</button>';
    }).join('') + '</div>';
  }

  const OPCOES_DE_UNIDADE = [{ id: 'R$', nome: 'R$' }, { id: 'kg', nome: 'kg' }, { id: '', nome: 'Outro número' }];
  const OPCOES_DE_SENTIDO = [{ id: 'min', nome: 'Pelo menos' }, { id: 'max', nome: 'No máximo' }];
  const OPCOES_DO_ANO = [{ id: 'ultimo', nome: 'O último valor' }, { id: 'soma', nome: 'A soma dos meses' }];

  // ---------- Tela Ajustes ----------

  function vezes(n) {
    return n + (n === 1 ? ' vez' : ' vezes');
  }

  function textoDoAlvo(meta) {
    if (meta.tipo === 'numero') return meta.alvo === null ? 'um número por mês' : textoDoAlvoNumero(meta, meta.alvo);
    if (meta.tipo === 'diaria' || meta.tipo === 'semanal') return meta.alvo + ' por semana';
    if (meta.tipo === 'mensal') return meta.alvo + ' por mês';
    return meta.alvo > 0 ? meta.alvo + ' no ano' : 'sem alvo, só contar';
  }

  // ---------- Plano do ano de um número ----------
  // A pessoa diz onde está hoje e quanto quer mudar no ano; o app sugere a meta de cada mês.

  // As palavras mudam conforme a meta: peso se "perde", dinheiro se "aumenta".
  function palavrasDoPlano(meta) {
    const baixar = meta.sentido === 'max';
    return {
      partida: meta.unidade === 'kg' ? 'Peso de hoje' : meta.unidade === 'R$' ? 'Valor de hoje' : 'Número de hoje',
      mudar: 'Quanto quero ' + (meta.unidade === 'kg' ? (baixar ? 'perder' : 'ganhar') : (baixar ? 'diminuir' : 'aumentar')) + ' no ano',
    };
  }

  // Atalhos para começar a acompanhar, com um toque, os números mais comuns.
  // Aqui vai só o nome e o jeito de contar: nenhum valor. Os valores são digitados no app.
  const ATALHOS_DE_NUMERO = [
    { id: 'peso', nome: 'Peso', saude: 'fisica', unidade: 'kg', sentido: 'max', noAno: 'ultimo' },
    { id: 'guardado', nome: 'Valor guardado', saude: 'financeira', unidade: 'R$', sentido: 'min', noAno: 'soma' },
    { id: 'saldo', nome: 'Saldo', saude: 'financeira', unidade: 'R$', sentido: 'min', noAno: 'ultimo' },
  ];

  // O ano do plano que está aberto em Ajustes.
  function anoDoPlano() {
    return L.anosDoPlano().indexOf(ui.planoAno) !== -1 ? ui.planoAno : L.anoPadraoDoPlano();
  }

  // Os meses que a tabela mostra: do ano que vem, todos; deste ano, de agora até dezembro.
  function mesesDoPlano(ano) {
    const mesAtual = L.mesDe(L.hoje());
    return L.mesesDoAno(ano).filter(function (mes) { return mes >= mesAtual; });
  }

  function textoDoValor(unidade, valor) {
    if (typeof valor !== 'number') return '';
    return unidade === 'R$' ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : numero(valor);
  }

  // Cartão de um número que evolui no ano (peso, saldo): onde estou hoje e quanto quero mudar.
  function cartaoDoPlano(meta, ano) {
    const id = esc(meta.id);
    const plano = L.resumoDoPlano(meta, ano);
    const palavras = palavrasDoPlano(meta);
    const campos = 'data-plano="' + id + '" data-ano="' + ano + '"';
    return '<div class="cartao plano-cartao s-' + esc(meta.saude) + '"><p class="plano-titulo">' + esc(meta.nome) + '</p>' +
      '<label class="campo"><span class="rotulo-campo">' + palavras.partida + '</span>' +
      campoDeValor(meta.unidade, campos + ' data-campo="partida"', plano.partida, palavras.partida + ' de ' + meta.nome) +
      '<span class="dica">É o ponto de partida do plano.</span></label>' +
      '<label class="campo"><span class="rotulo-campo">' + palavras.mudar + '</span>' +
      campoDeValor(meta.unidade, campos + ' data-campo="mudar"', plano.mudar, palavras.mudar + ' em ' + meta.nome) +
      '<span class="dica">' + (plano.temSugestao
        ? 'Dá uma média de ' + esc(valorComUnidade(meta, plano.media)) + ' por mês. Em dezembro: ' + esc(valorComUnidade(meta, plano.chegada)) + '.'
        : 'Preencha os dois campos e o app divide pelos meses até dezembro.') + '</span></label></div>';
  }

  // A tabela dos meses, com até duas metas lado a lado (mais do que isso não cabe no celular).
  // A sugestão do app já vem escrita; o que a pessoa digitou por cima fica em destaque.
  function tabelaDoPlano(metas, meses) {
    return '<div class="cartao plano-tabela" style="--colunas:' + metas.length + '">' +
      '<div class="plano-linha plano-cabeca"><span></span>' + metas.map(function (meta) {
        return '<span>' + esc(meta.nome) + (meta.unidade ? ' (' + esc(meta.unidade) + ')' : '') + '</span>';
      }).join('') + '</div>' +
      meses.map(function (mes) {
        return '<div class="plano-linha"><span class="plano-nome">' + esc(MESES[Number(mes.slice(5, 7)) - 1]) + '</span>' +
          metas.map(function (meta) {
            const m = L.metaDoNumero(meta, mes);
            // Destaque só quando existe uma sugestão do app e a pessoa pôs outro valor por cima.
            return '<input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" class="plano-celula s-' + esc(meta.saude) +
              (m.digitado && m.sugestao !== null ? ' seu' : '') + '" data-plano-mes="' + esc(meta.id) + '" data-mes="' + esc(mes) + '"' +
              ' value="' + esc(textoDoValor(meta.unidade, m.alvo)) + '" placeholder="' + (meta.unidade === 'R$' ? '0,00' : '0') + '"' +
              ' aria-label="' + esc('Meta de ' + meta.nome + ' em ' + mesLongo(mes)) + '">';
          }).join('') + '</div>';
      }).join('') + '</div>';
  }

  // Plano do ano, direto na tela Ajustes: onde estou hoje, quanto quero mudar e a meta de cada mês.
  function areaDoPlano() {
    const anos = L.anosDoPlano();
    const ano = anoDoPlano();
    const metas = L.metasDoTipo(estado, 'numero').filter(function (m) { return !m.pausada; });
    const meses = mesesDoPlano(ano);

    let html = '<h2 id="plano">Plano de ' + ano + '</h2>' +
      '<p class="dica">Diga onde você está hoje e quanto quer mudar no ano. O app divide pelos meses e sugere a meta de cada um.</p>' +
      fichas(anos.map(function (a) { return { id: String(a), nome: String(a) }; }), 'data-plano-ano', String(ano));

    // Números que evoluem (peso, saldo): um cartão para cada um.
    metas.forEach(function (meta) {
      if (meta.noAno !== 'soma') html += cartaoDoPlano(meta, ano);
    });

    if (metas.length) {
      html += '<h3 class="grupo">Metas de cada mês de ' + ano + '</h3>' +
        '<p class="dica">O app sugere pelo ritmo do ano. Digite só se quiser outro valor; apague o campo para voltar à sugestão.</p>';
      for (let i = 0; i < metas.length; i += 2) html += tabelaDoPlano(metas.slice(i, i + 2), meses);

      const temDestaque = metas.some(function (meta) {
        return meses.some(function (mes) { const m = L.metaDoNumero(meta, mes); return m.digitado && m.sugestao !== null; });
      });
      if (temDestaque) html += '<p class="dica plano-legenda"><i></i>Em destaque: valor que você digitou.</p>';

      // Número que se soma (valor guardado): botão de repetir e o total do ano.
      const somas = metas.filter(function (meta) { return meta.noAno === 'soma'; });
      const primeiro = MESES_LONGOS[Number(meses[0].slice(5, 7)) - 1];
      somas.forEach(function (meta) {
        html += '<button type="button" class="botao sec largo" data-plano-repetir="' + esc(meta.id) + '" data-ano="' + ano + '" data-mes="' + esc(meses[0]) + '"' +
          (L.metaDoNumero(meta, meses[0]).alvo === null || meses.length < 2 ? ' disabled' : '') + '>' +
          esc(somas.length > 1 ? 'Repetir ' + primeiro + ' em ' + meta.nome : 'Repetir ' + primeiro + ' nos outros meses') + '</button>';
      });
      somas.forEach(function (meta) {
        const plano = L.resumoDoPlano(meta, ano);
        if (plano.total !== null) {
          html += '<p class="plano-resumo">' + esc(meta.nome) + ' no ano: <b>' + esc(valorComUnidade(meta, plano.total)) + '</b></p>';
        }
      });
    }

    // Atalhos para o que ainda não é acompanhado.
    const nomes = estado.metas.map(function (m) { return m.nome.trim().toLowerCase(); });
    const atalhos = ATALHOS_DE_NUMERO.filter(function (a) { return nomes.indexOf(a.nome.toLowerCase()) === -1; });
    if (atalhos.length) {
      html += '<div class="cartao plano-atalhos"><p>' +
        (metas.length ? 'Acompanhar também:' : 'Toque no que você quer acompanhar. Depois é só digitar os seus valores.') + '</p>' +
        '<div class="botoes">' + atalhos.map(function (a) {
          return '<button type="button" class="botao sec" data-plano-atalho="' + a.id + '">+ ' + esc(a.nome) + '</button>';
        }).join('') + '</div>' +
        '<p class="dica">Outro número (dívida, medidas...): toque em “+ Criar meta” e escolha “Um número por mês”.</p></div>';
    }
    return html;
  }

  function editorDaMeta(meta) {
    const id = esc(meta.id);
    let html = '<div class="cartao editor s-' + esc(meta.saude) + '">';

    html += '<label class="campo"><span class="rotulo-campo">Nome</span>' +
      '<span class="entrada"><input type="text" class="texto" data-meta-nome="' + id + '" value="' + esc(meta.nome) + '" maxlength="60" autocomplete="off" enterkeyhint="done"></span></label>';

    html += '<div class="campo"><span class="rotulo-campo">Saúde</span>' +
      pilulasDeSaude('data-meta-saude="' + id + '"', meta.saude) + '</div>';

    if (meta.tipo === 'numero') {
      html += '<div class="campo"><span class="rotulo-campo">Unidade</span>' +
        fichas(OPCOES_DE_UNIDADE, 'data-meta-opcao="' + id + '" data-campo="unidade"', meta.unidade) + '</div>' +
        '<div class="campo"><span class="rotulo-campo">Alvo (opcional): quero chegar a</span>' +
        fichas(OPCOES_DE_SENTIDO, 'data-meta-opcao="' + id + '" data-campo="sentido"', meta.sentido) +
        campoDeValor(meta.unidade, 'data-meta-alvo-numero="' + id + '"', meta.alvo, 'Alvo de ' + meta.nome) +
        '<span class="dica">Deixe vazio para não ter alvo. A mudança vale a partir deste mês.' +
        (meta.noAno === 'soma' ? '' : ' Nos meses com plano do ano, vale a meta do plano.') + '</span></div>' +
        '<div class="campo"><span class="rotulo-campo">Na tela Ano, mostrar</span>' +
        fichas(OPCOES_DO_ANO, 'data-meta-opcao="' + id + '" data-campo="noAno"', meta.noAno) +
        '<span class="dica">A meta de cada mês desta meta fica mais abaixo nesta tela, em “Plano de ' + anoDoPlano() + '”.</span></div>';
    } else {
      const lim = L.limitesDoAlvo(meta);
      html += '<div class="campo"><span class="rotulo-campo">Alvo</span>' +
        '<div class="linha-alvo"><span class="alvo-texto">' + esc(textoDoAlvo(meta)) + '</span>' +
        '<div class="passo">' +
          '<button type="button" data-alvo="' + id + '" data-delta="-1" aria-label="Diminuir o alvo"' + (meta.alvo <= lim.min ? ' disabled' : '') + '>−</button>' +
          '<b>' + meta.alvo + '</b>' +
          '<button type="button" data-alvo="' + id + '" data-delta="1" aria-label="Aumentar o alvo"' + (meta.alvo >= lim.max ? ' disabled' : '') + '>+</button>' +
        '</div></div>' +
        (meta.tipo === 'anual' ? '' : '<span class="dica">A mudança vale a partir ' + (meta.tipo === 'mensal' ? 'deste mês' : 'desta semana') + '.</span>') +
        '</div>';
    }

    if (meta.tipo === 'diaria') {
      html += '<div class="campo"><span class="rotulo-campo">Dias em que aparece</span><div class="chips">' +
        [1, 2, 3, 4, 5, 6, 7].map(function (n) {
          const ligado = meta.dias.indexOf(n) !== -1;
          return '<button type="button" class="chip" data-meta-dia="' + id + '" data-numero="' + n + '" aria-pressed="' + ligado + '" aria-label="' + DIAS_CURTOS[n] + '">' + LETRAS[n] + '</button>';
        }).join('') + '</div></div>';
    }

    html += '<div class="botoes">' +
      '<button type="button" class="botao sec" data-pausar="' + id + '">' + (meta.pausada ? 'Retomar meta' : 'Pausar meta') + '</button>' +
      '<button type="button" class="botao perigo" data-apagar="' + id + '">' +
        (ui.apagando === meta.id ? 'Toque de novo para apagar' : 'Apagar meta') + '</button>' +
      '</div>' +
      '<p class="dica">' + (meta.pausada
        ? 'Pausada: não aparece nas telas nem conta. O que já foi marcado fica guardado.'
        : 'Pausar esconde a meta sem perder o que já foi marcado. Apagar remove a meta e as marcações dela.') + '</p>';

    return html + '</div>';
  }

  // As cinco formas de acompanhar uma meta, em palavras simples.
  const FORMAS = [
    { id: 'diaria', nome: 'Todo dia', sub: 'ou só em alguns dias da semana' },
    { id: 'semanal', nome: 'Algumas vezes por semana', sub: 'em qualquer dia' },
    { id: 'mensal', nome: 'Algumas vezes por mês', sub: 'você soma cada vez que acontecer' },
    { id: 'anual', nome: 'Algumas vezes no ano', sub: 'você registra o dia em que aconteceu' },
    { id: 'numero', nome: 'Um número por mês', sub: 'um valor que você digita, como peso ou dinheiro guardado' },
  ];

  const EXEMPLOS = {
    espiritual: 'Ex.: Oração da manhã',
    social: 'Ex.: Encontrar uma amiga',
    familiar: 'Ex.: Jantar em família',
    financeira: 'Ex.: Anotar os gastos',
    fisica: 'Ex.: Caminhar 30 minutos',
  };

  const ONDE_APARECE = {
    diaria: 'Ela já aparece na tela Hoje.',
    semanal: 'Ela já aparece na tela Hoje.',
    mensal: 'Ela já aparece na tela Mês.',
    numero: 'Ela já aparece na tela Mês.',
    anual: 'Ela já aparece na tela Ano.',
  };

  function novaMetaEmBranco() {
    return {
      nome: '', saude: 'espiritual', tipo: 'diaria',
      dias: [1, 2, 3, 4, 5, 6, 7],
      vezes: { semanal: 3, mensal: 1, anual: 1 },
      unidade: 'R$', sentido: 'min', alvoTexto: '', noAno: null,
    };
  }

  // Dinheiro costuma ser somado no ano; peso e outros números mostram o último valor.
  function noAnoDaNova() {
    return ui.nova.noAno || (ui.nova.unidade === 'R$' ? 'soma' : 'ultimo');
  }

  // A parte do formulário que muda conforme a forma de acompanhar.
  function detalheDaNovaMeta() {
    const n = ui.nova;
    if (n.tipo === 'diaria') {
      return '<div class="campo"><span class="rotulo-campo">Em quais dias?</span><div class="chips">' +
        [1, 2, 3, 4, 5, 6, 7].map(function (dia) {
          return '<button type="button" class="chip" data-nova-dia="' + dia + '" aria-pressed="' + (n.dias.indexOf(dia) !== -1) + '" aria-label="' + DIAS_CURTOS[dia] + '">' + LETRAS[dia] + '</button>';
        }).join('') + '</div>' +
        '<span class="dica">Ela aparece na tela Hoje nesses dias, para você marcar.</span></div>';
    }
    if (n.tipo === 'numero') {
      return '<div class="campo"><span class="rotulo-campo">Unidade</span>' +
        fichas(OPCOES_DE_UNIDADE, 'data-nova-opcao="unidade"', n.unidade) + '</div>' +
        '<div class="campo"><span class="rotulo-campo">Alvo (opcional): quero chegar a</span>' +
        fichas(OPCOES_DE_SENTIDO, 'data-nova-opcao="sentido"', n.sentido) +
        campoDeValor(n.unidade, 'data-nova="alvoTexto"', n.alvoTexto, 'Alvo') +
        '<span class="dica">Deixe vazio se não quiser alvo.</span></div>' +
        '<div class="campo"><span class="rotulo-campo">Na tela Ano, mostrar</span>' +
        fichas(OPCOES_DO_ANO, 'data-nova-opcao="noAno"', noAnoDaNova()) +
        '<span class="dica">Você digita o valor uma vez por mês, na tela Mês.</span></div>';
    }
    const lim = L.limitesDoAlvo({ tipo: n.tipo });
    const quantas = n.vezes[n.tipo];
    const textos = {
      semanal: ['Quantas vezes por semana?', vezes(quantas) + ' por semana', 'Ela aparece todo dia na tela Hoje. Você marca nos dias em que acontecer.'],
      mensal: ['Quantas vezes por mês?', vezes(quantas) + ' por mês', 'Você soma na tela Mês, cada vez que acontecer.'],
      anual: ['Quantas vezes no ano?', quantas ? vezes(quantas) + ' no ano' : 'sem alvo, só contar', 'Você registra na tela Ano, no dia em que acontecer.'],
    }[n.tipo];
    return '<div class="campo"><span class="rotulo-campo">' + textos[0] + '</span>' +
      '<div class="linha-alvo"><span class="alvo-texto">' + textos[1] + '</span>' +
      '<div class="passo">' +
        '<button type="button" data-nova-vezes="-1" aria-label="Diminuir"' + (quantas <= lim.min ? ' disabled' : '') + '>−</button>' +
        '<b>' + quantas + '</b>' +
        '<button type="button" data-nova-vezes="1" aria-label="Aumentar"' + (quantas >= lim.max ? ' disabled' : '') + '>+</button>' +
      '</div></div>' +
      '<span class="dica">' + textos[2] + '</span></div>';
  }

  // Criar meta em 3 perguntas: o nome, a saúde e como acompanhar.
  function formularioNovaMeta() {
    if (!ui.criando) {
      return (ui.recadoMeta ? '<p class="recado" role="status">' + esc(ui.recadoMeta) + '</p>' : '') +
        '<button type="button" class="botao largo" data-abrir-criar>+ Criar meta</button>';
    }
    const n = ui.nova;
    return '<div class="cartao editor s-' + esc(n.saude) + '" id="nova-meta">' +
      '<label class="campo"><span class="rotulo-campo">1. Qual é a meta?</span>' +
      '<span class="entrada"><input type="text" class="texto" data-nova="nome" value="' + esc(n.nome) + '" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="' + esc(EXEMPLOS[n.saude]) + '"></span></label>' +
      '<div class="campo"><span class="rotulo-campo">2. De qual saúde?</span>' + pilulasDeSaude('data-nova-saude', n.saude) + '</div>' +
      '<div class="campo"><span class="rotulo-campo">3. Como você quer acompanhar?</span><div class="opcoes">' +
      FORMAS.map(function (forma) {
        return '<button type="button" class="opcao" data-nova-tipo="' + forma.id + '" aria-pressed="' + (forma.id === n.tipo) + '">' +
          '<b>' + forma.nome + '</b><span>' + forma.sub + '</span></button>';
      }).join('') + '</div></div>' +
      detalheDaNovaMeta() +
      '<div class="botoes">' +
        '<button type="button" class="botao" data-criar>Criar meta</button>' +
        '<button type="button" class="botao sec" data-cancelar-criar>Cancelar</button>' +
      '</div></div>';
  }

  function telaAjustes() {
    let html = cabecalho('Metas', 'Ajustes');

    // Metas, por frequência
    html += '<h2>Minhas metas</h2>';
    html += estado.metas.length
      ? '<p class="dica">Toque numa meta para mudar, pausar ou apagar.</p>'
      : '<p class="dica">Você ainda não tem metas. Criar uma leva menos de um minuto.</p>';
    L.TIPOS.forEach(function (tipo) {
      const metas = L.metasDoTipo(estado, tipo.id);
      if (!metas.length) return;
      html += '<h3 class="grupo">' + tipo.nome + '</h3>';
      metas.forEach(function (meta) {
        const aberta = ui.editando === meta.id;
        html += '<button type="button" class="meta-linha s-' + esc(meta.saude) + (meta.pausada ? ' pausada' : '') + '" data-editar="' + esc(meta.id) + '" aria-expanded="' + aberta + '">' +
          '<span class="ponto"></span>' +
          '<span class="rotulo"><span class="nome">' + esc(meta.nome) + '</span>' +
          '<span class="extra">' + esc(nomeDaSaude(meta.saude)) + ' · ' + esc(textoDoAlvo(meta)) + (meta.pausada ? ' · pausada' : '') + '</span></span>' +
          '<span class="abre">' + SETA_BAIXO + '</span></button>';
        if (aberta) html += editorDaMeta(meta);
      });
    });
    html += formularioNovaMeta();

    return html + areaDoPlano() + areaDaAparencia() + areaDeBackup() + areaDoApp();
  }

  // Cor do app e tema claro ou escuro.
  function areaDaAparencia() {
    return '<h2>Aparência</h2><div class="cartao">' +
      '<span class="rotulo-campo">Cor</span><div class="amostras">' +
      CORES.map(function (cor) {
        return '<button type="button" class="amostra c-' + cor.id + '" data-aparencia-cor="' + cor.id + '"' +
          ' aria-pressed="' + (aparencia.cor === cor.id) + '"><i></i>' + cor.nome + '</button>';
      }).join('') + '</div>' +
      '<span class="rotulo-campo">Tema</span><div class="chips palavras">' +
      TEMAS.map(function (tema) {
        return '<button type="button" class="chip" data-aparencia-tema="' + tema.id + '"' +
          ' aria-pressed="' + (aparencia.tema === tema.id) + '">' + tema.nome + '</button>';
      }).join('') + '</div>' +
      '<p class="dica">' + (aparencia.tema === 'auto'
        ? 'Automático acompanha o modo claro ou escuro do iPhone.'
        : 'O app fica sempre no modo ' + aparencia.tema + ', mesmo que o iPhone mude.') + '</p></div>';
  }

  // ---------- Tela Sonhos ----------
  // Sonhos são conquistas maiores: têm prazo (curto, médio ou longo), passos e um dia de conquista.

  function sonhoEmBranco() {
    // A data já vem sugerida para daqui a um ano; a pessoa troca pelo mês que quiser.
    return { nome: '', ate: L.somaMeses(L.mesDe(L.hoje()), 12) };
  }

  // Frases sobre sonhos e metas, para dar ânimo na tela Sonhos. A cada semana aparece uma.
  const FRASES = [
    { texto: 'Tudo o que a mente humana pode conceber e acreditar, ela pode conquistar.', autor: 'Napoleon Hill' },
    { texto: 'Uma meta é um sonho com prazo.', autor: 'Napoleon Hill' },
    { texto: 'O ponto de partida de toda conquista é o desejo.', autor: 'Napoleon Hill' },
  ];

  function fraseDaSemana() {
    const semana = Math.floor(L.diasEntre('2024-01-01', L.inicioSemana(L.hoje())) / 7);
    const frase = FRASES[((semana % FRASES.length) + FRASES.length) % FRASES.length];
    return '<figure class="frase"><blockquote>“' + esc(frase.texto) + '”</blockquote>' +
      '<figcaption>' + esc(frase.autor) + '</figcaption></figure>';
  }

  function dinheiro(n) {
    return formatoDinheiro.format(n).replace(/\u00a0/g, ' ');
  }

  function corDoSonho(saude) {
    return saude ? ' s-' + esc(saude) : ' s-neutra';
  }

  function tempoQueFalta(t) {
    if (t.passou) return 'o prazo passou';
    if (t.dias === 0) return 'o prazo é hoje';
    if (t.dias === 1) return 'falta 1 dia';
    if (t.meses < 2) return 'faltam ' + t.dias + ' dias';
    if (t.meses < 24) return 'faltam ' + t.meses + ' meses';
    const anos = Math.floor(t.meses / 12);
    const resto = t.meses % 12;
    return 'faltam ' + anos + ' anos' + (resto ? ' e ' + resto + (resto === 1 ? ' mês' : ' meses') : '');
  }

  function textoDosPassos(l) {
    if (!l.passosTotal) return 'sem passos ainda';
    return l.passosFeitos + ' de ' + l.passosTotal + (l.passosTotal === 1 ? ' passo' : ' passos');
  }

  function emQueMesChega(chegada) {
    return chegada.mes ? 'você chega em ' + mesLongo(chegada.mes) : 'levaria mais de 100 anos';
  }

  // A calculadora do sonho que tem preço. Todos os números são digitados aqui, pela pessoa.
  function calculadoraDoSonho(l) {
    const s = l.sonho;
    const c = l.conta;
    const id = esc(s.id);
    const campo = function (qual, unidade, descricao) {
      return campoDeValor(unidade, 'data-sonho-valor="' + id + '" data-campo="' + qual + '"', s[qual], descricao);
    };

    let html = '<div class="campo"><span class="rotulo-campo">Quanto custa (opcional)</span>' +
      campo('valor', 'R$', 'Quanto custa o sonho') +
      (c ? '' : '<span class="dica">Para sonhos que têm preço: uma casa, um carro, uma viagem, um valor na conta.</span>') +
      '</div>';
    if (!c) return html;

    html += '<div class="campo"><span class="rotulo-campo">Quanto já tenho</span>' +
      campo('guardado', 'R$', 'Quanto já tenho guardado') + '</div>';

    html += '<div class="campo"><span class="rotulo-campo">Rendimento esperado (opcional)</span>' +
      campo('taxa', '% ao ano', 'Rendimento esperado por ano, em por cento') +
      '<span class="dica">A taxa que você espera da sua aplicação, já sem impostos e taxas. Vazio: sem render.</span></div>';

    html += '<div class="conta-sonho">' +
      '<p class="conta-titulo">' + (c.chegou ? 'Você já tem o valor deste sonho.' : 'Falta <b>' + dinheiro(c.falta) + '</b>') + '</p>' +
      '<div class="barra"><i style="width:' + c.porcento + '%"></i></div>' +
      '<p class="pequeno">' + dinheiro(c.guardado) + ' de ' + dinheiro(c.valor) + ' (' + c.porcento + '%)</p>';

    if (!c.chegou && c.passou) {
      html += '<p class="pequeno">A data passou. Escolha uma nova data para ver quanto guardar por mês.</p>';
    } else if (!c.chegou) {
      html += '<p class="conta-sub">Para chegar até ' + mesLongo(L.mesDe(s.ate)) + ' (' + (c.meses === 1 ? '1 mês' : c.meses + ' meses') + '), guardar por mês:</p>' +
        '<div class="conta-linha"><span>Sem render</span><b>' + dinheiro(c.semRender.porMes) + '</b></div>';
      if (c.rendendo) {
        html += '<div class="conta-linha"><span>Rendendo ' + numero(c.taxa) + '% ao ano</span><b>' +
          (c.rendendo.sozinho ? 'nada' : dinheiro(c.rendendo.porMes)) + '</b></div>' +
          (c.rendendo.sozinho ? '<p class="pequeno">O que você já tem, rendendo nessa taxa, chega lá sozinho.</p>' : '');
      }
    }
    html += '</div>';

    if (!c.chegou) {
      let chegada = 'Digite um valor para ver em que mês você chega.';
      if (c.inverso) {
        chegada = 'Guardando ' + dinheiro(c.inverso.porMes) + ' por mês: sem render, ' + emQueMesChega(c.inverso.semRender) +
          (c.inverso.rendendo ? '; rendendo ' + numero(c.taxa) + '% ao ano, ' + emQueMesChega(c.inverso.rendendo) : '') + '.';
      }
      html += '<div class="campo"><span class="rotulo-campo">Ou: quanto consigo guardar por mês</span>' +
        campo('porMes', 'R$', 'Quanto consigo guardar por mês') +
        '<span class="dica">' + esc(chegada) + '</span></div>';
    }

    return html + '<p class="dica conta-aviso">É uma estimativa com os números que você digitou. Rendimento não é garantido, e o app não indica onde aplicar.</p>';
  }

  // O que abre ao tocar num sonho: os passos, a data, a calculadora e os botões.
  function painelDoSonho(l) {
    const s = l.sonho;
    const id = esc(s.id);
    let html = '<div class="cartao editor' + corDoSonho(s.saude) + '">';

    if (l.tempo.passou) {
      html += '<div class="nota"><p>A data que você escolheu para este sonho passou. Sem pressa: dá para dar mais tempo, ou escolher outra data aqui embaixo.</p>' +
        '<button type="button" class="botao sec" data-mais-tempo="' + id + '">Dar mais 1 ano</button></div>';
    }

    html += '<div class="campo"><span class="rotulo-campo">Passos</span>' +
      (s.passos.length ? '' : '<span class="dica">Escreva o primeiro passo, mesmo que seja pequeno.</span>') +
      s.passos.map(function (p) {
        return '<div class="etapa">' +
          '<button type="button" class="etapa-feita" data-passo-feito="' + esc(p.id) + '" aria-pressed="' + p.feito + '">' +
          '<span class="caixa">' + CHECK + '</span><span class="etapa-texto">' + esc(p.texto) + '</span></button>' +
          '<button type="button" class="etapa-tirar" data-apagar-passo="' + esc(p.id) + '" aria-label="Tirar o passo: ' + esc(p.texto) + '">×</button></div>';
      }).join('') +
      (s.passos.length >= L.MAXIMO_DE_PASSOS ? '' :
        '<div class="novo-passo"><span class="entrada"><input type="text" class="texto" data-novo-passo value="' + esc(ui.passoTexto) + '" maxlength="100" autocomplete="off" enterkeyhint="done" placeholder="Próximo passo" aria-label="Novo passo"></span>' +
        '<button type="button" class="botao sec" data-adicionar-passo>Adicionar</button></div>') +
      '</div>';

    html += '<label class="campo"><span class="rotulo-campo">Até quando</span>' +
      '<span class="entrada"><input type="month" class="texto" data-sonho-ate="' + id + '" value="' + esc(L.mesDe(s.ate)) + '"></span>' +
      '<span class="dica">Até ' + esc(mesLongo(L.mesDe(s.ate))) + ': ' + tempoQueFalta(l.tempo) + '.</span></label>';

    html += calculadoraDoSonho(l);

    html += '<label class="campo"><span class="rotulo-campo">Sonho</span>' +
      '<span class="entrada"><input type="text" class="texto" data-sonho-nome="' + id + '" value="' + esc(s.nome) + '" maxlength="80" autocomplete="off" enterkeyhint="done"></span></label>';

    html += '<div class="campo"><span class="rotulo-campo">Saúde (opcional)</span>' +
      pilulasDeSaude('data-sonho-saude="' + id + '"', s.saude, true) + '</div>';

    html += '<div class="botoes">' +
      '<button type="button" class="botao" data-conquistar="' + id + '">Conquistei!</button>' +
      '<button type="button" class="botao perigo" data-apagar-sonho="' + id + '">' +
        (ui.sonhoApagando === s.id ? 'Toque de novo para apagar' : 'Apagar sonho') + '</button>' +
      '</div>';

    return html + '</div>';
  }

  function formularioNovoSonho() {
    if (!ui.criandoSonho) {
      return '<button type="button" class="botao largo" data-abrir-sonho>+ Novo sonho</button>';
    }
    const n = ui.novoSonho;
    return '<div class="cartao editor s-neutra" id="novo-sonho">' +
      '<label class="campo"><span class="pergunta">Qual é o seu sonho?</span>' +
      '<span class="entrada"><input type="text" class="texto" data-novo-sonho="nome" value="' + esc(n.nome) + '" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="Ex.: Fazer uma viagem em família"></span></label>' +
      '<label class="campo"><span class="rotulo-campo">Até quando?</span>' +
      '<span class="entrada"><input type="month" class="texto" data-novo-sonho="ate" value="' + esc(n.ate) + '"></span>' +
      '<span class="dica">Escolha o mês e o ano. Dá para mudar depois.</span></label>' +
      '<div class="botoes">' +
        '<button type="button" class="botao" data-criar-sonho>Criar sonho</button>' +
        '<button type="button" class="botao sec" data-cancelar-sonho>Cancelar</button>' +
      '</div></div>';
  }

  function telaSonhos() {
    const r = L.resumoSonhos(estado);
    let html = cabecalho('Curto, médio e longo prazo', 'Sonhos');

    if (!r.total && !ui.criandoSonho) {
      return html + fraseDaSemana() + '<div class="cartao vazio"><p><strong>Qual é o seu sonho?</strong>' +
        'Aqui ficam as conquistas maiores, que levam tempo. Você escolhe até quando quer chegar lá e vai riscando os passos.</p>' +
        '<div class="botoes"><button type="button" class="botao" data-abrir-sonho>Escrever meu primeiro sonho</button></div></div>';
    }

    html += fraseDaSemana();

    if (ui.recadoSonho) html += '<p class="recado" role="status">' + esc(ui.recadoSonho) + '</p>';

    // Os sonhos aparecem arrumados pelo tempo que falta; grupo sem sonho nem aparece.
    r.grupos.forEach(function (grupo) {
      if (!grupo.sonhos.length) return;
      html += '<h2>' + grupo.prazo.nome + ' <span class="leve">' + grupo.prazo.texto + '</span></h2>';
      grupo.sonhos.forEach(function (l) {
        const aberto = ui.sonhoAberto === l.sonho.id;
        html += '<button type="button" class="meta-linha' + corDoSonho(l.sonho.saude) + '" data-ver-sonho="' + esc(l.sonho.id) + '" aria-expanded="' + aberto + '">' +
          '<span class="ponto"></span>' +
          '<span class="rotulo"><span class="nome">' + esc(l.sonho.nome) + '</span>' +
          '<span class="extra">' + tempoQueFalta(l.tempo) + ' · ' +
            (l.conta ? (l.conta.chegou ? 'valor completo' : 'falta ' + dinheiro(l.conta.falta)) : textoDosPassos(l)) + '</span></span>' +
          '<span class="abre">' + SETA_BAIXO + '</span></button>';
        if (aberto) html += painelDoSonho(l);
      });
    });

    html += formularioNovoSonho();

    if (r.conquistados.length) {
      html += '<h2>Sonhos conquistados</h2>' + r.conquistados.map(function (s) {
        return '<div class="cartao conquistado' + corDoSonho(s.saude) + '">' +
          '<p class="nome">' + esc(s.nome) + '</p>' +
          '<p class="pequeno">Conquistado em ' + esc(diaComAno(s.conquistadoEm)) + '.</p>' +
          '<div class="botoes"><button type="button" class="botao sec" data-desfazer-conquista="' + esc(s.id) + '">Voltar para a lista</button></div></div>';
      }).join('');
    }
    return html;
  }

  // Guarda o passo que está escrito no campo do sonho aberto.
  function adicionarPassoDoCampo() {
    const sonho = L.sonhoPorId(estado, ui.sonhoAberto);
    const campo = areaTela.querySelector('[data-novo-passo]');
    if (!sonho || !campo) return;
    if (!campo.value.trim()) { campo.focus(); return; }
    L.adicionarPasso(sonho, campo.value);
    ui.passoTexto = '';
    salvar();
    desenhar();
    const novo = areaTela.querySelector('[data-novo-passo]');
    if (novo) novo.focus({ preventScroll: true });
  }

  // ---------- Este app: instalação e uso sem internet ----------

  const VERSAO_DO_APP = '5'; // ao publicar uma versão nova, troque aqui e em sw.js

  function instalado() {
    return navigator.standalone === true ||
      !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }

  function areaDoApp() {
    let semInternet;
    if (!('serviceWorker' in navigator)) semInternet = 'Este navegador não permite abrir o app sem internet.';
    else if (navigator.serviceWorker.controller) semInternet = 'Pronto para abrir sem internet.';
    else semInternet = 'O modo sem internet ainda está sendo preparado. Abra o app mais uma vez com internet.';

    return '<h2>Este app</h2><div class="cartao">' +
      (instalado()
        ? '<p class="linha-backup">Instalado na Tela de Início.</p>'
        : '<p class="linha-backup"><b>Para instalar no iPhone:</b> abra este endereço no Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”. ' +
          'Depois use sempre pelo ícone: o que você registra pelo ícone fica separado do que registra no Safari.</p>') +
      '<p class="linha-backup">' + semInternet + '</p>' +
      '<p class="dica">Versão ' + VERSAO_DO_APP + '</p></div>';
  }

  function areaDeBackup() {
    const ultimo = estado.avisos.ultimoBackup;
    let html = '<h2 id="backup">Backup</h2>' +
      '<p class="dica">Seus dados ficam só neste aparelho. O backup é um arquivo com tudo o que você registrou, para guardar em Arquivos ou no iCloud Drive.</p>' +
      '<div class="cartao">' +
      '<p class="linha-backup">' + (ultimo
        ? 'Último backup: <b>' + esc(diaComAno(ultimo)) + '</b> (' + haQuantosDias(L.diasEntre(ultimo, L.hoje())) + ').'
        : 'Você ainda não fez nenhum backup.') + '</p>' +
      '<div class="botoes">' +
        '<button type="button" class="botao" data-exportar>Exportar backup</button>' +
        '<label class="botao sec"><input type="file" class="so-leitor" accept="application/json,.json" data-importar>Importar backup</label>' +
      '</div>';

    if (ui.recado) {
      html += '<p class="recado' + (ui.recado.erro ? ' erro' : '') + '" role="status">' + esc(ui.recado.texto) + '</p>';
    }
    html += '</div>';

    // Depois de escolher o arquivo, o app mostra o que tem nele e pede confirmação.
    if (ui.importando) {
      const b = ui.importando;
      const aqui = L.resumoDosDados(estado);
      const descreve = function (r) {
        return r.diasMarcados + (r.diasMarcados === 1 ? ' dia marcado' : ' dias marcados') +
          (r.ultimoDia ? ', o último em ' + diaComAno(r.ultimoDia) : '');
      };
      html += '<div class="cartao confirmar">' +
        '<p><strong>Importar este backup?</strong>' +
        'Arquivo' + (b.exportadoEm ? ' de ' + esc(diaComAno(b.exportadoEm)) : '') + ': ' + esc(descreve(b.resumo)) + '.</p>' +
        '<p>Neste aparelho agora: ' + esc(descreve(aqui)) + '.</p>' +
        '<p>Importar troca tudo o que está neste aparelho pelo conteúdo do arquivo.</p>' +
        '<div class="botoes">' +
          '<button type="button" class="botao" data-confirmar-importar>Trocar pelos dados do arquivo</button>' +
          '<button type="button" class="botao sec" data-cancelar-importar>Cancelar</button>' +
        '</div></div>';
    }

    // No mesmo dia da importação dá para voltar atrás.
    if (copiaAntesDeImportar()) {
      html += '<button type="button" class="botao sec largo" data-desfazer-importar>Desfazer a importação de hoje</button>';
    }
    return html;
  }

  // ---------- Backup: exportar, importar e desfazer ----------

  function copiaAntesDeImportar() {
    try {
      const copia = JSON.parse(localStorage.getItem(GAVETA_DESFAZER) || 'null');
      if (copia && copia.em === L.hoje() && copia.dados) return copia;
      if (copia) localStorage.removeItem(GAVETA_DESFAZER); // cópia de outro dia: não serve mais
    } catch (e) { /* sem cópia */ }
    return null;
  }

  function backupFeito(texto) {
    estado.avisos.ultimoBackup = L.hoje();
    estado.avisos.lembreteAdiado = null;
    salvar();
    ui.recado = { texto: texto };
    desenhar();
  }

  function exportarBackup() {
    const nome = 'metas-backup-' + L.hoje() + '.json';
    const quando = L.hojeEhFixo() ? L.hoje() : new Date().toISOString();
    const texto = JSON.stringify(L.montarBackup(estado, quando), null, 2);

    const baixar = function () {
      const endereco = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = endereco;
      link.download = nome;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(endereco); }, 30000);
      backupFeito('Backup criado: ' + nome + '. Guarde o arquivo em um lugar seguro.');
    };

    // No iPhone, abre a folha de compartilhar ("Salvar em Arquivos").
    // No computador, baixa o arquivo direto.
    let arquivo = null;
    try { arquivo = new File([texto], nome, { type: 'application/json' }); } catch (e) { /* navegador antigo */ }
    const telaDeToque = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (arquivo && telaDeToque && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      navigator.share({ files: [arquivo], title: 'Backup Metas' }).then(function () {
        backupFeito('Backup criado: ' + nome + '.');
      }).catch(function (erro) {
        if (erro && erro.name === 'AbortError') {
          ui.recado = { texto: 'Backup cancelado. Nada foi salvo.' };
          desenhar();
        } else {
          baixar();
        }
      });
    } else {
      baixar();
    }
  }

  function arquivoEscolhido(arquivo) {
    const leitor = new FileReader();
    leitor.onload = function () {
      const lido = L.lerBackup(String(leitor.result || ''));
      if (lido.ok) {
        ui.importando = lido;
        ui.recado = null;
      } else {
        ui.importando = null;
        ui.recado = { texto: lido.erro, erro: true };
      }
      desenhar();
    };
    leitor.onerror = function () {
      ui.importando = null;
      ui.recado = { texto: 'Não consegui abrir este arquivo.', erro: true };
      desenhar();
    };
    leitor.readAsText(arquivo);
  }

  function voltarParaHojeEmTudo() {
    const hoje = L.hoje();
    ui.dia = hoje;
    ui.semana = L.inicioSemana(hoje);
    ui.mes = L.mesDe(hoje);
    ui.ano = anoPadrao();
    ui.editando = null;
    ui.apagando = null;
    ui.sonhoAberto = null;
    ui.sonhoApagando = null;
  }

  function confirmarImportacao() {
    if (!ui.importando) return;
    try {
      localStorage.setItem(GAVETA_DESFAZER, JSON.stringify({ em: L.hoje(), dados: estado }));
    } catch (e) { /* sem espaço para a cópia: segue sem o "desfazer" */ }
    estado = ui.importando.dados;
    estado.avisos.ultimoBackup = L.hoje(); // o que está no aparelho agora é igual ao arquivo
    estado.avisos.lembreteAdiado = null;
    ui.importando = null;
    ui.recado = { texto: 'Backup importado. Os dados deste aparelho agora são os do arquivo.' };
    voltarParaHojeEmTudo();
  }

  function desfazerImportacao() {
    const copia = copiaAntesDeImportar();
    if (!copia) return;
    estado = L.completar(copia.dados);
    try { localStorage.removeItem(GAVETA_DESFAZER); } catch (e) { /* tudo bem */ }
    ui.recado = { texto: 'Importação desfeita. Voltaram os dados que estavam neste aparelho.' };
    voltarParaHojeEmTudo();
  }

  const TELAS = {
    hoje: telaHoje,
    semana: telaSemana,
    mes: telaMes,
    ano: telaAno,
    sonhos: telaSonhos,
    ajustes: telaAjustes,
  };

  // ---------- Desenhar ----------

  const areaTela = document.getElementById('tela');
  const areaSobreposta = document.getElementById('sobreposto');
  let precisaDesenhar = false; // algo foi digitado e a tela ainda mostra textos antigos
  let dedoNaTela = false;
  let relogio = null;

  function desenhar() {
    precisaDesenhar = false;
    clearTimeout(relogio);
    areaTela.innerHTML = TELAS[ui.tela]();
    document.querySelectorAll('.abas button').forEach(function (botao) {
      if (botao.dataset.aba === ui.tela) botao.setAttribute('aria-current', 'page');
      else botao.removeAttribute('aria-current');
    });

    // Resumo de domingo, por cima de tudo.
    areaSobreposta.innerHTML = ui.resumoAberto ? telaResumoDeDomingo() : '';
    areaSobreposta.hidden = !ui.resumoAberto;
    document.body.classList.toggle('com-folha', ui.resumoAberto);
  }

  // No domingo, o resumo da semana abre sozinho uma vez.
  function conferirResumoDeDomingo() {
    if (ui.resumoAberto || digitando() || !L.deveMostrarResumo(estado)) return;
    ui.resumoAberto = true;
    desenhar();
    const titulo = document.getElementById('titulo-resumo');
    if (titulo) titulo.focus({ preventScroll: true });
    areaSobreposta.scrollTop = 0;
  }

  function digitando() {
    const el = document.activeElement;
    return !!el && areaTela.contains(el) && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
  }

  // Depois de digitar num campo, a tela só é redesenhada quando você sai dele,
  // para o teclado não fechar no meio.
  function desenharQuandoDer() {
    clearTimeout(relogio);
    relogio = setTimeout(function () {
      if (!precisaDesenhar) return;
      if (dedoNaTela) { desenharQuandoDer(); return; }
      if (digitando()) return;
      desenhar();
    }, 120);
  }

  function irPara(tela) {
    if (tela !== ui.tela) {
      ui.recado = null;
      ui.importando = null;
      ui.recadoMeta = null;
      ui.recadoSonho = null;
    }
    ui.tela = tela;
    ui.apagando = null;
    ui.sonhoApagando = null;
    desenhar();
    window.scrollTo(0, 0);
  }

  // ---------- Comemoração ----------
  // Confetes e um cartão de parabéns com uma frase. Aparece em três momentos:
  // o dia ficou completo, a semana fechou com tudo no alvo, um sonho foi conquistado.

  const areaFesta = document.getElementById('festa');
  let relogioDaFesta = null;
  const ultimaFrase = {}; // para não repetir a mesma frase duas vezes seguidas

  const SELO_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 7.5"/></svg>';
  const SELO_TACA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H5V7a3 3 0 0 0 3 3M16 5.5h3V7a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4"/></svg>';
  const SELO_ESTRELA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>';

  // Para trocar, tirar ou incluir uma frase, é só mexer nestas listas.
  const FESTAS = {
    dia: {
      titulo: 'Parabéns!',
      sobre: 'Todas as metas de hoje feitas',
      selo: SELO_CHECK,
      confetes: 30,
      frases: [
        { texto: 'Dia completo. Você fez o que disse que ia fazer.' },
        { texto: 'Uma jornada de mil milhas começa com um único passo.', autor: 'Lao Tsé' },
        { texto: 'Você não precisa ser grande para começar, mas precisa começar para ser grande.', autor: 'Zig Ziglar' },
      ],
    },
    semana: {
      titulo: 'Parabéns pela semana!',
      sobre: 'Todas as metas da semana no alvo',
      selo: SELO_TACA,
      confetes: 46,
      frases: [
        { texto: 'Semana fechada. É assim que os sonhos saem do papel.' },
        { texto: 'O sucesso é a soma de pequenos esforços repetidos dia após dia.', autor: 'Robert Collier' },
        { texto: 'A disciplina é a ponte entre metas e realizações.', autor: 'Jim Rohn' },
      ],
    },
    sonho: {
      titulo: 'Sonho conquistado!',
      sobre: 'Você chegou lá',
      selo: SELO_ESTRELA,
      confetes: 64,
      frases: [
        { texto: 'Você sonhou, deu prazo e chegou lá.' },
        { texto: 'Todos os nossos sonhos podem se tornar realidade, se tivermos a coragem de persegui-los.', autor: 'Walt Disney' },
        { texto: 'Paciência, persistência e suor formam uma combinação imbatível para o sucesso.', autor: 'Napoleon Hill' },
      ],
    },
  };

  const CORES_DOS_CONFETES = ['rgb(var(--a1))', 'rgb(var(--a2))', 'rgb(var(--a3))',
    'var(--espiritual)', 'var(--social)', 'var(--familiar)', 'var(--financeira)', 'var(--fisica)'];

  function sorteio(ate) {
    return Math.floor(Math.random() * ate);
  }

  // Sorteia uma frase do grupo, diferente da última que apareceu.
  function fraseDaFesta(tipo) {
    const frases = FESTAS[tipo].frases;
    let i = sorteio(frases.length);
    if (frases.length > 1 && i === ultimaFrase[tipo]) i = (i + 1) % frases.length;
    ultimaFrase[tipo] = i;
    return frases[i];
  }

  // Cada confete cai de um ponto do alto, com tamanho, cor, tempo e giro sorteados.
  function confetes(quantos) {
    let html = '';
    for (let i = 0; i < quantos; i++) {
      const tamanho = 6 + sorteio(7);
      html += '<i' + (i % 3 === 0 ? ' class="redondo"' : '') + ' style="left:' + sorteio(101) + '%;' +
        'width:' + tamanho + 'px;height:' + (i % 3 === 0 ? tamanho : tamanho + 5) + 'px;' +
        'background:' + CORES_DOS_CONFETES[i % CORES_DOS_CONFETES.length] + ';' +
        'animation-delay:' + (sorteio(70) / 100) + 's;animation-duration:' + (1.8 + sorteio(130) / 100) + 's;' +
        '--desvio:' + (sorteio(141) - 70) + 'px;--giro:' + ((sorteio(2) ? 1 : -1) * (360 + sorteio(720))) + 'deg"></i>';
    }
    return '<div class="confetes" aria-hidden="true">' + html + '</div>';
  }

  // festa = { tipo: 'dia' | 'semana' | 'sonho', sequencia, nome }
  function mostrarFesta(festa) {
    const modelo = FESTAS[festa.tipo];
    if (!modelo) return;
    const frase = fraseDaFesta(festa.tipo);
    areaFesta.innerHTML = confetes(modelo.confetes) +
      '<div class="festa-cartao" role="dialog" aria-modal="true" aria-labelledby="titulo-festa">' +
        '<span class="festa-selo">' + modelo.selo + '</span>' +
        '<p class="sobre">' + esc(modelo.sobre) + '</p>' +
        '<h2 id="titulo-festa">' + esc(modelo.titulo) + '</h2>' +
        (festa.nome ? '<p class="festa-nome">' + esc(festa.nome) + '</p>' : '') +
        '<p class="festa-frase">' + esc(frase.autor ? '“' + frase.texto + '”' : frase.texto) + '</p>' +
        (frase.autor ? '<p class="festa-autor">' + esc(frase.autor) + '</p>' : '') +
        (festa.sequencia >= 2 ? '<p class="festa-sequencia">' + festa.sequencia + ' dias completos seguidos</p>' : '') +
        '<button type="button" class="botao" data-fechar-festa>Continuar</button>' +
      '</div>';
    areaFesta.hidden = false;
    const botao = areaFesta.querySelector('button');
    if (botao) botao.focus({ preventScroll: true });
    // Some sozinha depois de alguns segundos; um toque em qualquer lugar fecha antes.
    clearTimeout(relogioDaFesta);
    relogioDaFesta = setTimeout(fecharFesta, 8000);
  }

  function fecharFesta() {
    clearTimeout(relogioDaFesta);
    areaFesta.hidden = true;
    areaFesta.innerHTML = '';
  }

  areaFesta.addEventListener('click', fecharFesta);
  document.addEventListener('keydown', function (evento) {
    if (evento.key === 'Escape' && !areaFesta.hidden) fecharFesta();
  });

  // ---------- Toques ----------

  document.addEventListener('pointerdown', function () { dedoNaTela = true; });
  ['pointerup', 'pointercancel'].forEach(function (nome) {
    document.addEventListener(nome, function () { dedoNaTela = false; });
  });

  document.addEventListener('click', function (evento) {
    dedoNaTela = false;
    const alvo = evento.target.closest('button');
    if (!alvo || alvo.disabled) return;
    const d = alvo.dataset;
    const hoje = L.hoje();

    // Se o dia virou com o app aberto, primeiro mostra o novo dia.
    // O toque não é aplicado, para nada ser marcado no dia errado.
    if (hoje !== ui.hojeVisto) {
      conferirViradaDoDia();
      if (!d.aba) return;
    }

    if (!('apagar' in d)) ui.apagando = null;
    if (!('apagarSonho' in d)) ui.sonhoApagando = null;

    if ('adicionarPasso' in d) {
      adicionarPassoDoCampo(); // guarda e desenha sozinho
      return;
    }

    if (d.aparenciaCor || d.aparenciaTema) {
      mudarAparencia(d.aparenciaCor, d.aparenciaTema);
      desenhar();
      return;
    }

    if (d.aba) {
      // Tocar de novo na aba em que já se está volta para hoje / este mês / este ano.
      if (d.aba === ui.tela) {
        ui.dia = hoje;
        ui.semana = L.inicioSemana(hoje);
        ui.mes = L.mesDe(hoje);
        ui.ano = anoPadrao();
      }
      irPara(d.aba);
      return;
    }

    if ('exportar' in d) {
      exportarBackup(); // desenha a tela sozinho quando termina
      return;
    }

    if (d.fecharResumo) {
      estado.avisos.resumoVisto = L.inicioSemana(hoje);
      ui.resumoAberto = false;
      ui.dia = hoje;
      ui.semana = L.inicioSemana(hoje);
      salvar();
      irPara(d.fecharResumo === 'semana' ? 'semana' : 'hoje');
      return;
    }

    // Botão das telas vazias: abre Ajustes já com o formulário de nova meta.
    if (d.criarPrimeira) {
      ui.criando = true;
      ui.nova.tipo = d.criarPrimeira;
      irPara('ajustes');
      ui.recadoMeta = null;
      const campo = areaTela.querySelector('[data-nova="nome"]');
      if (campo) {
        campo.scrollIntoView({ block: 'center' });
        campo.focus({ preventScroll: true });
      }
      return;
    }

    if ('verSugestoes' in d) {
      ui.semana = L.inicioSemana(hoje);
      irPara('semana');
      const titulo = document.getElementById('sugestoes');
      if (titulo) titulo.scrollIntoView();
      return;
    }

    let festa = null; // se este toque merece comemoração, ela aparece depois de a tela ser desenhada

    if ('adiarBackup' in d) {
      estado.avisos.lembreteAdiado = hoje;
    } else if (d.aceitarSugestao) {
      L.aceitarSugestao(estado, d.aceitarSugestao, Number(d.novo));
    } else if (d.manterAlvo) {
      L.manterAlvo(estado, d.manterAlvo);
    } else if ('confirmarImportar' in d) {
      confirmarImportacao();
    } else if ('cancelarImportar' in d) {
      ui.importando = null;
    } else if ('desfazerImportar' in d) {
      desfazerImportacao();
    } else if (d.marcar) {
      // Só ao marcar (não ao desmarcar) o app confere se o dia ou a semana ficaram completos.
      if (L.alternar(estado, ui.dia, d.marcar)) festa = L.festaAoMarcar(estado, ui.dia);
    } else if (d.dia) {
      ui.dia = d.dia;
    } else if (d.moverDia) {
      const novoDia = L.somaDias(ui.dia, 7 * Number(d.moverDia));
      ui.dia = novoDia > hoje ? hoje : novoDia;
    } else if ('voltarHoje' in d) {
      ui.dia = hoje;
    } else if ('entendiIlegivel' in d) {
      dadosIlegiveis = false;
    } else if ('voltarMes' in d) {
      ui.mes = L.mesDe(hoje);
    } else if (d.moverSemana) {
      const novaSemana = L.somaDias(ui.semana, 7 * Number(d.moverSemana));
      const atual = L.inicioSemana(hoje);
      ui.semana = novaSemana > atual ? atual : novaSemana;
    } else if (d.moverMes) {
      const novoMes = L.somaMeses(ui.mes, Number(d.moverMes));
      ui.mes = novoMes > L.mesDe(hoje) ? L.mesDe(hoje) : novoMes;
    } else if (d.contar) {
      L.mudarContagemMes(estado, ui.mes, d.contar, Number(d.delta));
    } else if (d.moverAno) {
      ui.ano = Math.min(anoPadrao(), Math.max(L.primeiroAno(estado), ui.ano + Number(d.moverAno)));
    } else if (d.registrar) {
      if (L.anoDe(hoje) === ui.ano) L.registrar(estado, d.registrar, hoje);
    } else if (d.desfazer) {
      L.desfazerRegistro(estado, d.desfazer, ui.ano);
    } else if (d.editar) {
      ui.editando = ui.editando === d.editar ? null : d.editar;
    } else if (d.alvo) {
      const meta = L.metaPorId(estado, d.alvo);
      if (meta) L.mudarAlvo(meta, meta.alvo + Number(d.delta));
    } else if (d.metaDia) {
      const meta = L.metaPorId(estado, d.metaDia);
      if (meta) L.alternarDiaDaMeta(meta, Number(d.numero));
    } else if (d.pausar) {
      const meta = L.metaPorId(estado, d.pausar);
      if (meta) { if (meta.pausada) L.retomar(meta); else L.pausar(meta); }
    } else if (d.apagar) {
      if (ui.apagando === d.apagar) {
        L.apagarMeta(estado, d.apagar);
        ui.apagando = null;
        ui.editando = null;
      } else {
        ui.apagando = d.apagar;
      }
    } else if ('metaSaude' in d) {
      const meta = L.metaPorId(estado, d.metaSaude);
      if (meta) meta.saude = d.saude;
    } else if (d.metaOpcao) {
      // Unidade, "pelo menos / no máximo" e o que mostrar no ano, numa meta de número.
      const meta = L.metaPorId(estado, d.metaOpcao);
      const validos = { unidade: L.UNIDADES, sentido: ['min', 'max'], noAno: ['ultimo', 'soma'] }[d.campo];
      if (meta && validos && validos.indexOf(d.valor) !== -1) meta[d.campo] = d.valor;
    } else if ('planoAno' in d) {
      ui.planoAno = Number(d.valor);
    } else if (d.planoRepetir) {
      const meta = L.metaPorId(estado, d.planoRepetir);
      if (meta) L.repetirNoPlano(meta, Number(d.ano), d.mes);
    } else if (d.planoAtalho) {
      // Um toque cria a meta de número já do jeito certo (peso, valor guardado, saldo).
      const atalho = ATALHOS_DE_NUMERO.filter(function (a) { return a.id === d.planoAtalho; })[0];
      if (atalho) {
        L.criarMeta(estado, {
          nome: atalho.nome, saude: atalho.saude, tipo: 'numero',
          unidade: atalho.unidade, sentido: atalho.sentido, alvoNumero: null, noAno: atalho.noAno,
        });
      }
    } else if ('abrirCriar' in d) {
      ui.criando = true;
      ui.recadoMeta = null;
    } else if ('cancelarCriar' in d) {
      ui.criando = false;
      ui.nova = novaMetaEmBranco();
    } else if ('novaSaude' in d) {
      ui.nova.saude = d.saude;
    } else if (d.novaTipo) {
      ui.nova.tipo = d.novaTipo;
    } else if (d.novaDia) {
      // Liga ou desliga um dia (sempre sobra pelo menos um).
      const numeroDoDia = Number(d.novaDia);
      const posicao = ui.nova.dias.indexOf(numeroDoDia);
      if (posicao === -1) ui.nova.dias.push(numeroDoDia);
      else if (ui.nova.dias.length > 1) ui.nova.dias.splice(posicao, 1);
      ui.nova.dias.sort();
    } else if (d.novaVezes) {
      const lim = L.limitesDoAlvo({ tipo: ui.nova.tipo });
      const atual = ui.nova.vezes[ui.nova.tipo];
      if (typeof atual === 'number') ui.nova.vezes[ui.nova.tipo] = Math.max(lim.min, Math.min(lim.max, atual + Number(d.novaVezes)));
    } else if (d.novaOpcao) {
      ui.nova[d.novaOpcao] = d.valor;
    } else if ('criar' in d) {
      if (!ui.nova.nome.trim()) {
        const campo = areaTela.querySelector('[data-nova="nome"]');
        if (campo) campo.focus();
        return;
      }
      const n = ui.nova;
      const meta = L.criarMeta(estado, {
        nome: n.nome, saude: n.saude, tipo: n.tipo, dias: n.dias, vezes: n.vezes[n.tipo],
        unidade: n.unidade, sentido: n.sentido, alvoNumero: L.interpretarNumero(n.alvoTexto), noAno: noAnoDaNova(),
      });
      ui.criando = false;
      ui.nova = novaMetaEmBranco();
      ui.nova.saude = meta.saude;
      ui.editando = null;
      ui.recadoMeta = 'Meta criada: “' + meta.nome + '”. ' + ONDE_APARECE[meta.tipo] +
        (meta.tipo === 'numero' ? ' A meta de cada mês fica logo abaixo, em “Plano de ' + anoDoPlano() + '”.' : '');
    } else if ('abrirSonho' in d) {
      ui.criandoSonho = true;
      ui.recadoSonho = null;
    } else if ('cancelarSonho' in d) {
      ui.criandoSonho = false;
      ui.novoSonho = sonhoEmBranco();
    } else if ('criarSonho' in d) {
      // Sem nome ou sem data, o cursor vai para o campo que falta.
      const falta = !ui.novoSonho.nome.trim() ? 'nome' : !L.ehMes(ui.novoSonho.ate) ? 'ate' : null;
      if (falta) {
        const campo = areaTela.querySelector('[data-novo-sonho="' + falta + '"]');
        if (campo) campo.focus();
        return;
      }
      const sonho = L.criarSonho(estado, ui.novoSonho);
      ui.criandoSonho = false;
      ui.novoSonho = sonhoEmBranco();
      ui.passoTexto = '';
      ui.sonhoAberto = sonho.id; // abre já para escrever os passos
    } else if (d.verSonho) {
      ui.sonhoAberto = ui.sonhoAberto === d.verSonho ? null : d.verSonho;
      ui.passoTexto = '';
      ui.recadoSonho = null;
    } else if (d.passoFeito || d.apagarPasso) {
      const sonho = L.sonhoPorId(estado, ui.sonhoAberto);
      if (sonho && d.passoFeito) L.alternarPasso(sonho, d.passoFeito);
      if (sonho && d.apagarPasso) L.apagarPasso(sonho, d.apagarPasso);
    } else if ('sonhoSaude' in d) {
      const sonho = L.sonhoPorId(estado, d.sonhoSaude);
      if (sonho) sonho.saude = d.saude || null;
    } else if (d.maisTempo) {
      const sonho = L.sonhoPorId(estado, d.maisTempo);
      if (sonho) L.darMaisTempo(sonho);
    } else if (d.conquistar) {
      const sonho = L.sonhoPorId(estado, d.conquistar);
      if (sonho) {
        L.conquistar(sonho);
        ui.sonhoAberto = null;
        ui.recadoSonho = 'Parabéns! “' + sonho.nome + '” agora está nos sonhos conquistados.';
        festa = { tipo: 'sonho', nome: sonho.nome };
      }
    } else if (d.desfazerConquista) {
      const sonho = L.sonhoPorId(estado, d.desfazerConquista);
      if (sonho) L.desfazerConquista(sonho);
      ui.recadoSonho = null;
    } else if (d.apagarSonho) {
      if (ui.sonhoApagando === d.apagarSonho) {
        L.apagarSonho(estado, d.apagarSonho);
        ui.sonhoApagando = null;
        ui.sonhoAberto = null;
      } else {
        ui.sonhoApagando = d.apagarSonho;
      }
    } else {
      return;
    }

    salvar();
    desenhar();

    // Devolve o foco ao botão tocado (ajuda quem usa leitor de tela ou teclado).
    const chave = ['marcar', 'editar', 'verSonho', 'passoFeito'].filter(function (k) { return d[k]; })[0];
    if (chave) {
      const atributo = chave.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); });
      const seletor = '[data-' + atributo + '="' + String(d[chave]).replace(/["\\]/g, '\\$&') + '"]';
      const novo = areaTela.querySelector(seletor);
      if (novo) novo.focus({ preventScroll: true });
    }

    if (festa) mostrarFesta(festa);
  });

  // ---------- Campos digitados ----------

  // O formulário de nova meta guarda o que foi digitado enquanto você escreve.
  document.addEventListener('input', function (evento) {
    const d = evento.target.dataset || {};
    if (d.nova) ui.nova[d.nova] = evento.target.value;
    if (d.novoSonho) ui.novoSonho[d.novoSonho] = evento.target.value;
    if ('novoPasso' in d) ui.passoTexto = evento.target.value;
  });

  document.addEventListener('change', function (evento) {
    const campo = evento.target;
    const d = campo.dataset || {};

    if (d.nova) {
      ui.nova[d.nova] = campo.value;
      return;
    }
    if (d.novoSonho) {
      ui.novoSonho[d.novoSonho] = campo.value;
      return;
    }
    if ('novoPasso' in d) {
      ui.passoTexto = campo.value;
      return;
    }

    if ('importar' in d) {
      if (campo.files && campo.files[0]) arquivoEscolhido(campo.files[0]);
      return;
    }

    if (d.metaNome) {
      const meta = L.metaPorId(estado, d.metaNome);
      const nome = campo.value.trim();
      if (meta && nome) meta.nome = nome;
    } else if (d.numeroMes) {
      L.definirNumeroDoMes(estado, ui.mes, d.numeroMes, L.interpretarNumero(campo.value));
    } else if (d.metaAlvoNumero) {
      const meta = L.metaPorId(estado, d.metaAlvoNumero);
      if (meta) L.definirAlvoNumero(meta, L.interpretarNumero(campo.value));
    } else if (d.plano) {
      // Plano do ano: "onde estou hoje" e "quanto quero mudar no ano".
      const meta = L.metaPorId(estado, d.plano);
      if (meta) L.definirPlano(meta, Number(d.ano), d.campo, L.interpretarNumero(campo.value));
    } else if (d.planoMes) {
      // Meta de um mês. Campo vazio, ou igual à sugestão do app, volta a ser calculado sozinho.
      const meta = L.metaPorId(estado, d.planoMes);
      if (meta) {
        const valor = L.interpretarNumero(campo.value);
        L.definirMetaDoPlano(meta, d.mes, valor === L.metaDoNumero(meta, d.mes).sugestao ? null : valor);
      }
    } else if (d.sonhoNome) {
      const sonho = L.sonhoPorId(estado, d.sonhoNome);
      const nome = campo.value.trim();
      if (sonho && nome) sonho.nome = nome;
    } else if (d.sonhoAte) {
      const sonho = L.sonhoPorId(estado, d.sonhoAte);
      if (sonho) L.mudarData(sonho, campo.value); // data apagada ou torta: fica a que estava
    } else if (d.sonhoValor) {
      const sonho = L.sonhoPorId(estado, d.sonhoValor);
      if (sonho) L.definirValorDoSonho(sonho, d.campo, L.interpretarNumero(campo.value));
    } else {
      return;
    }

    salvar();
    precisaDesenhar = true;
    if (campo.tagName === 'SELECT') desenhar();
    else desenharQuandoDer();
  });

  document.addEventListener('focusout', function () {
    if (precisaDesenhar) desenharQuandoDer();
  });

  // A tecla "OK" do teclado fecha o campo.
  document.addEventListener('keydown', function (evento) {
    if (evento.key !== 'Enter' || evento.target.tagName !== 'INPUT') return;
    if ('novoPasso' in evento.target.dataset) {
      evento.preventDefault();
      adicionarPassoDoCampo(); // "OK" no campo do passo já adiciona
    } else {
      evento.target.blur();
    }
  });

  // ---------- Virada do dia ----------

  // Se o app ficou aberto e o dia virou, mostra o novo dia ao voltar para ele.
  function conferirViradaDoDia() {
    const hoje = L.hoje();
    if (hoje !== ui.hojeVisto) {
      ui.hojeVisto = hoje;
      ui.dia = hoje;
      ui.semana = L.inicioSemana(hoje);
      ui.mes = L.mesDe(hoje);
      ui.ano = anoPadrao();
      if (!digitando()) desenhar();
    }
    conferirResumoDeDomingo();
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) conferirViradaDoDia();
  });
  window.addEventListener('focus', conferirViradaDoDia);
  window.addEventListener('pageshow', conferirViradaDoDia);

  desenhar();
  conferirResumoDeDomingo();

  // ---------- Funcionar sem internet ----------
  // O arquivo sw.js guarda uma cópia do app no aparelho (veja a explicação lá).
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sem https não funciona; o app segue normal */ });
    });
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (ui.tela !== 'ajustes') return;
      precisaDesenhar = true;
      desenharQuandoDer();
    });
  }

  // Pede ao aparelho para não apagar os registros por conta própria quando faltar espaço.
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(function () { /* se não der, segue como antes */ });
  }
})();
