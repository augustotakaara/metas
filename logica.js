/*
  logica.js: as regras do app, sem nada de tela.
  Aqui ficam as datas, a lista de metas e as contas da semana, do mês e do ano.
  Nenhuma meta vem pronta: quem usa o app cria as suas em Ajustes.
  Tudo o que é digitado fica guardado só no aparelho.
*/
(function (global) {
  'use strict';

  const L = {};

  // As 5 saúdes, na ordem em que aparecem nas telas.
  L.SAUDES = [
    { id: 'espiritual', nome: 'Espiritual' },
    { id: 'social', nome: 'Social' },
    { id: 'familiar', nome: 'Familiar' },
    { id: 'financeira', nome: 'Financeira' },
    { id: 'fisica', nome: 'Física' },
  ];

  L.TIPOS = [
    { id: 'diaria', nome: 'Diárias', singular: 'Diária' },
    { id: 'semanal', nome: 'Semanais', singular: 'Semanal' },
    { id: 'mensal', nome: 'Mensais', singular: 'Mensal' },
    { id: 'numero', nome: 'Números do mês', singular: 'Número do mês' },
    { id: 'anual', nome: 'Anuais', singular: 'Anual' },
  ];

  // Unidades de uma meta do tipo "número do mês". '' = número sem unidade.
  L.UNIDADES = ['R$', 'kg', ''];

  // Os três prazos de um sonho.
  L.PRAZOS = [
    { id: 'curto', nome: 'Curto prazo', texto: 'até 1 ano', anos: 1 },
    { id: 'medio', nome: 'Médio prazo', texto: 'até 3 anos', anos: 3 },
    { id: 'longo', nome: 'Longo prazo', texto: 'mais de 3 anos', anos: 5 },
  ];

  // Nome deste app dentro dos arquivos de backup (diferente do app "Metas 2027").
  L.ID_DO_APP = 'metas-pessoais';

  const TODOS_OS_DIAS = [1, 2, 3, 4, 5, 6, 7]; // 1 = segunda ... 7 = domingo

  function doisDigitos(n) {
    return String(n).padStart(2, '0');
  }

  // ---------- Datas ----------
  // Cada dia é guardado como texto "AAAA-MM-DD" (ex.: "2027-01-04").
  // Cada mês é guardado como "AAAA-MM" (ex.: "2027-01").

  let hojeFixo = null; // usado só nos testes, para fingir outra data

  L.definirHoje = function (chave) {
    hojeFixo = /^\d{4}-\d{2}-\d{2}$/.test(chave || '') ? chave : null;
  };
  L.hojeEhFixo = function () {
    return hojeFixo !== null;
  };
  L.hoje = function () {
    return hojeFixo || L.chave(new Date());
  };

  L.chave = function (data) {
    return data.getFullYear() + '-' + doisDigitos(data.getMonth() + 1) + '-' + doisDigitos(data.getDate());
  };

  // Meio-dia evita qualquer surpresa com fuso ou horário de verão.
  L.data = function (chave) {
    const p = chave.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2], 12);
  };

  L.somaDias = function (chave, n) {
    const d = L.data(chave);
    d.setDate(d.getDate() + n);
    return L.chave(d);
  };

  // 1 = segunda ... 7 = domingo
  L.diaSemana = function (chave) {
    const n = L.data(chave).getDay();
    return n === 0 ? 7 : n;
  };

  // A semana vai de segunda a domingo.
  L.inicioSemana = function (chave) {
    return L.somaDias(chave, 1 - L.diaSemana(chave));
  };

  L.diasDaSemana = function (chave) {
    const inicio = L.inicioSemana(chave);
    return [0, 1, 2, 3, 4, 5, 6].map(function (n) {
      return L.somaDias(inicio, n);
    });
  };

  L.mesDe = function (chave) {
    return chave.slice(0, 7);
  };

  L.anoDe = function (chave) {
    return Number(chave.slice(0, 4));
  };

  L.somaMeses = function (mes, n) {
    const p = mes.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1 + n, 1, 12);
    return d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1);
  };

  L.mesesDoAno = function (ano) {
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) {
      return ano + '-' + doisDigitos(m);
    });
  };

  // ---------- Metas ----------

  // O app começa sem nenhuma meta: quem usa é que cria as suas, em Ajustes.
  L.estadoNovo = function () {
    return {
      versao: 1,
      inicio: L.hoje(), // primeiro dia de uso, para saber se existe "semana anterior"
      metas: [],
      marcas: {}, // { "2027-01-04": { idDaMeta: 1, ... } }
      meses: {}, // { "2027-01": { feitos: { idDaMeta: 2 }, numeros: { idDaMeta: 68.5 } } }
      registros: {}, // { idDaMeta: ["2027-03-14", ...] }
      sonhos: [], // { id, nome, prazo, saude, criadoEm, ate, passos: [{ id, texto, feito }], conquistadoEm, valor, guardado, taxa, porMes }
      avisos: avisosNovos(),
    };
  };

  // Lembretes do app: quando foi o último backup, o que já foi visto ou adiado.
  function avisosNovos() {
    return {
      ultimoBackup: null, // dia do último backup exportado
      lembreteAdiado: null, // dia em que você tocou em "Agora não"
      resumoVisto: null, // semana cujo resumo de domingo já foi visto
      sugestoes: {}, // { idDaMeta: semana em que você escolheu manter o alvo }
      festaDoDia: null, // último dia em que o app comemorou o dia completo
      festaDaSemana: null, // última semana em que o app comemorou a semana fechada
    };
  }

  // Garante que dados antigos ou incompletos tenham todos os campos.
  L.completar = function (estado) {
    const novo = L.estadoNovo();
    if (!estado || typeof estado !== 'object') return novo;
    if (!Array.isArray(estado.metas)) estado.metas = novo.metas;
    ['marcas', 'meses', 'registros', 'avisos'].forEach(function (campo) {
      if (!estado[campo] || typeof estado[campo] !== 'object' || Array.isArray(estado[campo])) estado[campo] = novo[campo];
    });
    const avisosPadrao = avisosNovos();
    Object.keys(avisosPadrao).forEach(function (campo) {
      if (estado.avisos[campo] === undefined) estado.avisos[campo] = avisosPadrao[campo];
    });
    if (!estado.avisos.sugestoes || typeof estado.avisos.sugestoes !== 'object') estado.avisos.sugestoes = {};
    if (!Array.isArray(estado.sonhos)) estado.sonhos = [];
    // Sonhos criados antes da calculadora ganham os campos de valor, vazios.
    estado.sonhos.forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      L.CAMPOS_DE_VALOR.forEach(function (campo) {
        if (typeof s[campo] !== 'number') s[campo] = null;
      });
    });
    // Plano do ano de um número: se algum pedaço veio torto, joga fora só esse pedaço.
    estado.metas.forEach(function (m) {
      if (!m || typeof m !== 'object' || m.planos === undefined) return;
      if (m.tipo !== 'numero' || !m.planos || typeof m.planos !== 'object' || Array.isArray(m.planos)) { delete m.planos; return; }
      Object.keys(m.planos).forEach(function (ano) {
        const p = m.planos[ano];
        if (!/^\d{4}$/.test(ano) || !p || typeof p !== 'object') { delete m.planos[ano]; return; }
        if (typeof p.partida !== 'number') p.partida = null;
        if (typeof p.mudar !== 'number') p.mudar = null;
        if (!L.ehMes(p.desde) || p.desde.slice(0, 4) !== ano) p.desde = ano + '-01';
        if (!p.metas || typeof p.metas !== 'object' || Array.isArray(p.metas)) p.metas = {};
      });
    });
    if (!estado.inicio) estado.inicio = novo.inicio;
    if (!estado.versao) estado.versao = novo.versao;
    return estado;
  };

  // O primeiro ano que o app mostra é o ano em que ele começou a ser usado.
  L.primeiroAno = function (estado) {
    return Math.min(L.anoDe(estado.inicio), L.anoDe(L.hoje()));
  };

  L.metaPorId = function (estado, id) {
    return estado.metas.filter(function (m) { return m.id === id; })[0] || null;
  };

  L.metasDoTipo = function (estado, tipo) {
    return estado.metas.filter(function (m) { return m.tipo === tipo; });
  };

  L.valeNoDia = function (meta, chave) {
    return !meta.dias || meta.dias.indexOf(L.diaSemana(chave)) !== -1;
  };

  // Uma meta diária ou semanal conta numa semana se já existia e não estava pausada.
  // As pausas ficam guardadas como [semana em que pausou, semana em que voltou].
  L.ativaNaSemana = function (meta, inicio) {
    if (meta.criadaEm && L.inicioSemana(meta.criadaEm) > inicio) return false;
    return !(meta.pausas || []).some(function (p) {
      return p[0] <= inicio && (p[1] === null || inicio < p[1]);
    });
  };

  // O alvo que valia num certo período (semana "AAAA-MM-DD" ou mês "AAAA-MM").
  // Assim, mudar o alvo hoje não muda o julgamento das semanas que já passaram.
  L.alvoEm = function (meta, periodo) {
    if (!meta.alvos || !meta.alvos.length) return meta.alvo;
    let valor = meta.alvos[0].alvo;
    meta.alvos.forEach(function (a) {
      if (a.desde <= periodo) valor = a.alvo;
    });
    return valor;
  };

  L.alvoNaSemana = function (meta, inicio) {
    return L.alvoEm(meta, inicio);
  };

  L.limitesDoAlvo = function (meta) {
    if (meta.tipo === 'diaria') return { min: 1, max: (meta.dias || TODOS_OS_DIAS).length };
    if (meta.tipo === 'semanal') return { min: 1, max: 7 };
    if (meta.tipo === 'mensal') return { min: 1, max: 31 };
    return { min: 0, max: 999 };
  };

  L.mudarAlvo = function (meta, novo) {
    const lim = L.limitesDoAlvo(meta);
    novo = Math.max(lim.min, Math.min(lim.max, novo));
    if (novo === meta.alvo) return novo;
    if (meta.tipo !== 'anual') {
      const hoje = L.hoje();
      const desde = meta.tipo === 'mensal' ? L.mesDe(hoje) : L.inicioSemana(hoje);
      if (!meta.alvos || !meta.alvos.length) meta.alvos = [{ desde: '', alvo: meta.alvo }];
      const ultimo = meta.alvos[meta.alvos.length - 1];
      if (ultimo.desde === desde) ultimo.alvo = novo;
      else meta.alvos.push({ desde: desde, alvo: novo });
    }
    meta.alvo = novo;
    return novo;
  };

  // Liga ou desliga um dia da semana numa meta diária (sempre sobra pelo menos um dia).
  L.alternarDiaDaMeta = function (meta, numero) {
    const dias = (meta.dias || TODOS_OS_DIAS).slice();
    const posicao = dias.indexOf(numero);
    if (posicao === -1) dias.push(numero);
    else if (dias.length > 1) dias.splice(posicao, 1);
    dias.sort();
    const antes = (meta.dias || TODOS_OS_DIAS).length;
    meta.dias = dias;
    // Se o alvo era "todos os dias", continua sendo; senão só reduz se passou do limite.
    if (meta.alvo === antes || meta.alvo > dias.length) L.mudarAlvo(meta, dias.length);
  };

  L.pausar = function (meta) {
    if (meta.pausada) return;
    meta.pausada = true;
    if (!meta.pausas) meta.pausas = [];
    meta.pausas.push([L.inicioSemana(L.hoje()), null]);
  };

  L.retomar = function (meta) {
    if (!meta.pausada) return;
    meta.pausada = false;
    const ultima = (meta.pausas || [])[meta.pausas ? meta.pausas.length - 1 : 0];
    if (ultima && ultima[1] === null) ultima[1] = L.inicioSemana(L.hoje());
  };

  // "dados" vem do formulário de Ajustes: nome, saúde, tipo e, conforme o tipo,
  // os dias (diária), quantas vezes (semanal, mensal, anual) ou unidade e alvo (número).
  L.criarMeta = function (estado, dados) {
    const tipo = L.TIPOS.some(function (t) { return t.id === dados.tipo; }) ? dados.tipo : 'diaria';
    const saude = L.SAUDES.some(function (s) { return s.id === dados.saude; }) ? dados.saude : 'espiritual';
    const meta = {
      id: 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36),
      nome: String(dados.nome || '').trim() || 'Nova meta',
      saude: saude,
      tipo: tipo,
      alvo: 1,
      criadaEm: L.hoje(),
    };
    if (tipo === 'diaria') {
      let dias = TODOS_OS_DIAS.filter(function (n) { return Array.isArray(dados.dias) && dados.dias.indexOf(n) !== -1; });
      if (!dias.length) dias = TODOS_OS_DIAS.slice();
      meta.dias = dias;
      meta.alvo = dias.length;
    } else if (tipo === 'numero') {
      meta.unidade = L.UNIDADES.indexOf(dados.unidade) !== -1 ? dados.unidade : '';
      meta.sentido = dados.sentido === 'max' ? 'max' : 'min'; // chegar a "pelo menos" ou "no máximo"
      meta.alvo = typeof dados.alvoNumero === 'number' ? dados.alvoNumero : null; // null = sem alvo
      meta.noAno = dados.noAno === 'soma' ? 'soma' : 'ultimo'; // o que a tela Ano mostra
    } else {
      if (tipo === 'semanal') meta.dias = TODOS_OS_DIAS.slice();
      const lim = L.limitesDoAlvo(meta);
      const vezes = Math.round(Number(dados.vezes));
      meta.alvo = isFinite(vezes) ? Math.max(lim.min, Math.min(lim.max, vezes)) : 1;
    }
    estado.metas.push(meta);
    return meta;
  };
  // Apaga a meta e tudo o que foi marcado nela.
  L.apagarMeta = function (estado, id) {
    estado.metas = estado.metas.filter(function (m) { return m.id !== id; });
    Object.keys(estado.marcas).forEach(function (dia) {
      delete estado.marcas[dia][id];
      if (!Object.keys(estado.marcas[dia]).length) delete estado.marcas[dia];
    });
    Object.keys(estado.meses).forEach(function (mes) {
      const m = estado.meses[mes];
      if (m.feitos) {
        delete m.feitos[id];
        if (!Object.keys(m.feitos).length) delete m.feitos;
      }
      if (m.numeros) {
        delete m.numeros[id];
        if (!Object.keys(m.numeros).length) delete m.numeros;
      }
      if (!Object.keys(m).length) delete estado.meses[mes];
    });
    delete estado.registros[id];
  };

  // O que aparece na tela Hoje para um certo dia.
  L.metasDoDia = function (estado, chave) {
    const inicio = L.inicioSemana(chave);
    const ativas = estado.metas.filter(function (m) { return L.ativaNaSemana(m, inicio); });
    return {
      diarias: ativas.filter(function (m) { return m.tipo === 'diaria' && L.valeNoDia(m, chave); }),
      semanais: ativas.filter(function (m) { return m.tipo === 'semanal'; }),
    };
  };

  // ---------- Marcações do dia ----------

  L.marcada = function (estado, chave, id) {
    return !!(estado.marcas[chave] && estado.marcas[chave][id]);
  };

  // Marca se estava desmarcada e desmarca se estava marcada.
  L.alternar = function (estado, chave, id) {
    const dia = estado.marcas[chave] || (estado.marcas[chave] = {});
    if (dia[id]) {
      delete dia[id];
      if (Object.keys(dia).length === 0) delete estado.marcas[chave];
      return false;
    }
    dia[id] = 1;
    return true;
  };

  L.progressoDia = function (estado, chave) {
    const diarias = L.metasDoDia(estado, chave).diarias;
    const feito = diarias.filter(function (m) {
      return L.marcada(estado, chave, m.id);
    }).length;
    return { feito: feito, total: diarias.length };
  };

  // ---------- Semana ----------

  L.feitosNaSemana = function (estado, id, inicio) {
    return L.diasDaSemana(inicio).filter(function (c) {
      return L.marcada(estado, c, id);
    }).length;
  };

  // Tudo o que a tela Semana precisa, já calculado.
  // Se a semana ainda está em andamento, a comparação com a semana anterior
  // vai só até o mesmo dia da semana, para ser uma comparação justa.
  L.resumoSemana = function (estado, chave) {
    const hoje = L.hoje();
    const inicio = L.inicioSemana(chave);
    const dias = L.diasDaSemana(inicio);
    const inicioAnterior = L.somaDias(inicio, -7);
    const emAndamento = L.inicioSemana(hoje) === inicio;
    const diasComparados = emAndamento ? L.diaSemana(hoje) : 7;
    // Só existe comparação se o app já era usado em algum dia da semana anterior.
    const temAnterior = estado.inicio <= L.somaDias(inicio, -1);

    const feitosAnterior = function (id) {
      return L.diasDaSemana(inicioAnterior).slice(0, diasComparados).filter(function (c) {
        return L.marcada(estado, c, id);
      }).length;
    };

    const metas = estado.metas.filter(function (m) {
      return m.tipo === 'diaria' && L.ativaNaSemana(m, inicio);
    }).concat(estado.metas.filter(function (m) {
      return m.tipo === 'semanal' && L.ativaNaSemana(m, inicio);
    }));

    const linhas = metas.map(function (meta) {
      const feito = L.feitosNaSemana(estado, meta.id, inicio);
      const alvo = L.alvoNaSemana(meta, inicio);
      return {
        meta: meta,
        feito: feito,
        alvo: alvo,
        noAlvo: feito >= alvo,
        dias: dias.map(function (c) {
          return {
            chave: c,
            vale: L.valeNoDia(meta, c),
            feito: L.marcada(estado, c, meta.id),
            futuro: c > hoje,
          };
        }),
        anterior: temAnterior ? feitosAnterior(meta.id) : null,
      };
    });

    return {
      inicio: inicio,
      fim: dias[6],
      dias: dias,
      linhas: linhas,
      temAnterior: temAnterior,
      emAndamento: emAndamento,
      diasComparados: diasComparados,
      diasRestantes: emAndamento ? 7 - L.diaSemana(hoje) : 0,
      noAlvo: linhas.filter(function (l) { return l.noAlvo; }).length,
    };
  };

  // ---------- Comemorações ----------
  // O app comemora quando o dia fica completo e quando a semana fecha com tudo no alvo.

  // Dia completo: havia metas de todo dia para marcar e todas foram marcadas.
  L.diaCompleto = function (estado, chave) {
    const p = L.progressoDia(estado, chave);
    return p.total > 0 && p.feito === p.total;
  };

  // Semana fechada: todas as metas da semana (as de todo dia e as de algumas vezes) no alvo.
  L.semanaFechada = function (estado, chave) {
    const resumo = L.resumoSemana(estado, chave);
    return resumo.linhas.length > 0 && resumo.noAlvo === resumo.linhas.length;
  };

  // Quantos dias completos seguidos, terminando no dia "chave".
  // Dia sem nenhuma meta para marcar (uma folga) não conta e também não quebra a sequência.
  L.sequenciaDeDias = function (estado, chave) {
    const primeiro = Object.keys(estado.marcas).sort()[0];
    if (!primeiro) return 0;
    let n = 0;
    for (let c = chave; c >= primeiro; c = L.somaDias(c, -1)) {
      if (!L.progressoDia(estado, c).total) continue;
      if (!L.diaCompleto(estado, c)) break;
      n++;
    }
    return n;
  };

  // Chamada logo depois de marcar uma meta no dia "chave". Diz se há o que comemorar
  // e anota, para a festa não se repetir no mesmo dia nem na mesma semana.
  // Só comemora o dia de hoje e a semana em andamento: corrigir um dia antigo não faz festa.
  L.festaAoMarcar = function (estado, chave) {
    const hoje = L.hoje();
    const semana = L.inicioSemana(hoje);
    const a = estado.avisos;
    const dia = chave === hoje && a.festaDoDia !== hoje && L.diaCompleto(estado, hoje);
    const fechou = L.inicioSemana(chave) === semana && a.festaDaSemana !== semana && L.semanaFechada(estado, hoje);
    if (!dia && !fechou) return null;
    if (dia) a.festaDoDia = hoje;
    if (fechou) a.festaDaSemana = semana;
    return {
      tipo: fechou ? 'semana' : 'dia', // se os dois acontecem no mesmo toque, vale a festa maior
      sequencia: L.diaCompleto(estado, hoje) ? L.sequenciaDeDias(estado, hoje) : 0,
    };
  };

  // ---------- Mês ----------

  function mesParaGravar(estado, mes) {
    return estado.meses[mes] || (estado.meses[mes] = {});
  }

  function limparMesVazio(estado, mes) {
    const m = estado.meses[mes];
    if (m && !Object.keys(m).length) delete estado.meses[mes];
  }

  L.contagemMes = function (estado, mes, id) {
    const m = estado.meses[mes];
    return (m && m.feitos && m.feitos[id]) || 0;
  };

  L.mudarContagemMes = function (estado, mes, id, delta) {
    const m = mesParaGravar(estado, mes);
    const feitos = m.feitos || (m.feitos = {});
    const novo = Math.max(0, (feitos[id] || 0) + delta);
    if (novo) feitos[id] = novo;
    else delete feitos[id];
    if (!Object.keys(feitos).length) delete m.feitos;
    limparMesVazio(estado, mes);
    return novo;
  };

  function arredonda(n, casas) {
    const f = Math.pow(10, casas);
    return Math.round(n * f) / f;
  }

  // ---------- Números do mês (peso, valor guardado... o que a pessoa criar) ----------

  L.numeroDoMes = function (estado, mes, id) {
    const m = estado.meses[mes];
    return m && m.numeros && typeof m.numeros[id] === 'number' ? m.numeros[id] : null;
  };

  L.definirNumeroDoMes = function (estado, mes, id, valor) {
    const m = mesParaGravar(estado, mes);
    const numeros = m.numeros || (m.numeros = {});
    if (valor === null) delete numeros[id];
    else numeros[id] = valor;
    if (!Object.keys(numeros).length) delete m.numeros;
    limparMesVazio(estado, mes);
  };

  // O registro mais recente de um número antes de um certo mês.
  L.numeroAnterior = function (estado, id, antesDe) {
    const meses = Object.keys(estado.meses).filter(function (k) {
      return k < antesDe && L.numeroDoMes(estado, k, id) !== null;
    }).sort();
    if (!meses.length) return null;
    const mes = meses[meses.length - 1];
    return { mes: mes, valor: L.numeroDoMes(estado, mes, id) };
  };

  // Muda o alvo de um número a partir deste mês (os meses passados ficam com o alvo antigo).
  L.definirAlvoNumero = function (meta, novo) {
    if (novo === meta.alvo) return;
    const desde = L.mesDe(L.hoje());
    if (!meta.alvos || !meta.alvos.length) meta.alvos = [{ desde: '', alvo: meta.alvo }];
    const ultimo = meta.alvos[meta.alvos.length - 1];
    if (ultimo.desde === desde) ultimo.alvo = novo;
    else meta.alvos.push({ desde: desde, alvo: novo });
    meta.alvo = novo;
  };

  // true / false, ou null quando não há valor ou não há alvo.
  L.numeroNoAlvo = function (meta, valor, alvo) {
    if (typeof valor !== 'number' || typeof alvo !== 'number') return null;
    return meta.sentido === 'max' ? valor <= alvo : valor >= alvo;
  };

  // ---------- Plano do ano de um número ----------
  // Para um número do mês (peso, saldo, valor guardado...), a pessoa pode montar um plano do ano.
  // Fica guardado na meta, por ano: meta.planos = { "2027": { partida, mudar, desde, metas } }
  //   partida: onde ela está hoje (ex.: o peso de hoje)
  //   mudar:   quanto quer mudar no ano (perder, se a meta é "no máximo"; aumentar, se é "pelo menos")
  //   desde:   primeiro mês do plano; a mudança é dividida igualmente dele até dezembro
  //   metas:   { "2027-03": valor } só para os meses em que ela digitou um valor próprio
  // Nenhum valor vem no código: tudo é digitado em Ajustes.
  //
  // Número que se soma no ano (ex.: valor guardado em cada mês) não tem partida nem mudança:
  // a sugestão de cada mês é o alvo da meta, e o plano guarda só os meses com valor próprio.

  function casasDe(meta) {
    return meta.unidade === 'kg' ? 1 : 2;
  }

  // O plano pode ser montado para este ano ou para o próximo.
  L.anosDoPlano = function () {
    const ano = L.anoDe(L.hoje());
    return [ano, ano + 1];
  };

  // Em dezembro, o plano que faz sentido montar é o do ano que vem.
  L.anoPadraoDoPlano = function () {
    const hoje = L.hoje();
    return L.anoDe(hoje) + (Number(hoje.slice(5, 7)) === 12 ? 1 : 0);
  };

  function planoGuardado(meta, ano) {
    return (meta.planos && meta.planos[String(ano)]) || null;
  }

  // Plano do ano em curso começa no mês em que foi montado; o de outro ano, em janeiro.
  function planoParaGravar(meta, ano) {
    if (!meta.planos) meta.planos = {};
    const chave = String(ano);
    if (!meta.planos[chave]) {
      const mesAtual = L.mesDe(L.hoje());
      meta.planos[chave] = {
        partida: null,
        mudar: null,
        desde: Number(mesAtual.slice(0, 4)) === Number(ano) ? mesAtual : chave + '-01',
        metas: {},
      };
    }
    return meta.planos[chave];
  }

  function limparPlanoVazio(meta, ano) {
    const p = planoGuardado(meta, ano);
    if (p && p.partida === null && p.mudar === null && !Object.keys(p.metas).length) delete meta.planos[String(ano)];
    if (meta.planos && !Object.keys(meta.planos).length) delete meta.planos;
  }

  // Guarda o ponto de partida ('partida') ou quanto mudar no ano ('mudar'). Vazio (null) apaga.
  L.definirPlano = function (meta, ano, campo, valor) {
    if (meta.tipo !== 'numero' || (campo !== 'partida' && campo !== 'mudar')) return;
    const p = planoParaGravar(meta, ano);
    const novo = typeof valor === 'number' && isFinite(valor) && valor >= 0 ? valor : null;
    if (novo === p[campo]) { limparPlanoVazio(meta, ano); return; }
    // Os meses que já passaram ficam com a meta que tinham: mudar o plano hoje não mexe no passado.
    const mesAtual = L.mesDe(L.hoje());
    if (meta.noAno !== 'soma') {
      L.mesesDoAno(ano).forEach(function (mes) {
        if (mes >= mesAtual || typeof p.metas[mes] === 'number') return;
        const antiga = sugestaoDoPlano(meta, p, mes);
        if (antiga !== null) p.metas[mes] = antiga;
      });
    }
    p[campo] = novo;
    // Novo "onde estou hoje" no meio do ano: o plano recomeça deste mês.
    if (campo === 'partida' && mesAtual.slice(0, 4) === String(ano) && p.desde < mesAtual) p.desde = mesAtual;
    limparPlanoVazio(meta, ano);
  };

  // Guarda a meta que a pessoa digitou para um mês. Vazio (null) volta para a sugestão do app.
  L.definirMetaDoPlano = function (meta, mes, valor) {
    if (meta.tipo !== 'numero' || !L.ehMes(mes)) return;
    const ano = Number(mes.slice(0, 4));
    const p = planoParaGravar(meta, ano);
    if (typeof valor === 'number' && isFinite(valor) && valor >= 0) p.metas[mes] = valor;
    else delete p.metas[mes];
    limparPlanoVazio(meta, ano);
  };

  // Copia a meta de um mês (janeiro, se não disser qual) para os meses seguintes do ano.
  // Vale para o número que se soma, como o valor guardado.
  L.repetirNoPlano = function (meta, ano, desde) {
    if (meta.tipo !== 'numero' || meta.noAno !== 'soma') return false;
    const primeiro = L.ehMes(desde) && desde.slice(0, 4) === String(ano) ? desde : ano + '-01';
    const meses = L.mesesDoAno(ano).filter(function (mes) { return mes >= primeiro; });
    const valor = L.metaDoNumero(meta, meses[0]).alvo;
    if (valor === null) return false;
    meses.slice(1).forEach(function (mes) {
      // Se o valor já é a sugestão daquele mês, não precisa guardar nada.
      L.definirMetaDoPlano(meta, mes, L.metaDoNumero(meta, mes).sugestao === valor ? null : valor);
    });
    return true;
  };

  // A sugestão do app para um mês, ou null se não há como sugerir.
  function sugestaoDoPlano(meta, p, mes) {
    if (meta.noAno === 'soma') {
      const alvo = L.alvoEm(meta, mes);
      return typeof alvo === 'number' ? alvo : null;
    }
    if (!p || typeof p.partida !== 'number' || typeof p.mudar !== 'number' || mes < p.desde) return null;
    const primeiro = Number(p.desde.slice(5, 7));
    const meses = 13 - primeiro; // do primeiro mês do plano até dezembro
    const passo = Number(mes.slice(5, 7)) - primeiro + 1;
    const sinal = meta.sentido === 'max' ? -1 : 1;
    return Math.max(0, arredonda(p.partida + sinal * p.mudar * passo / meses, casasDe(meta)));
  }

  // A meta de um mês: o que a pessoa digitou, ou a sugestão do plano, ou (sem plano) o alvo da meta.
  L.metaDoNumero = function (meta, mes) {
    const p = planoGuardado(meta, mes.slice(0, 4));
    const digitado = p && typeof p.metas[mes] === 'number' ? p.metas[mes] : null;
    const sugestao = sugestaoDoPlano(meta, p, mes);
    const doPlano = digitado !== null || (meta.noAno !== 'soma' && sugestao !== null);
    const fixo = L.alvoEm(meta, mes);
    return {
      alvo: digitado !== null ? digitado : sugestao !== null ? sugestao : (typeof fixo === 'number' ? fixo : null),
      sugestao: sugestao,
      digitado: digitado !== null,
      doPlano: doPlano,
      // O ponto de partida só vale do mês em que o plano começou (ou recomeçou) em diante.
      partida: doPlano && p && typeof p.partida === 'number' && mes >= p.desde ? p.partida : null,
    };
  };

  // Tudo o que a tela de Ajustes mostra sobre o plano de um ano.
  L.resumoDoPlano = function (meta, ano) {
    const p = planoGuardado(meta, ano);
    const soma = meta.noAno === 'soma';
    // Número que se soma: o ano inteiro. Número que evolui: do primeiro mês do plano em diante
    // (sem plano ainda, do mês de hoje em diante, que é onde ele começaria).
    const mesAtual = L.mesDe(L.hoje());
    const primeiroMes = soma ? ano + '-01'
      : p ? p.desde
      : Number(mesAtual.slice(0, 4)) === Number(ano) ? mesAtual : ano + '-01';
    const meses = L.mesesDoAno(ano).filter(function (mes) { return mes >= primeiroMes; }).map(function (mes) {
      const m = L.metaDoNumero(meta, mes);
      return { mes: mes, alvo: m.alvo, sugestao: m.sugestao, digitado: m.digitado };
    });
    const completo = !soma && !!p && typeof p.partida === 'number' && typeof p.mudar === 'number';
    const comAlvo = meses.filter(function (m) { return m.alvo !== null; });
    return {
      ano: Number(ano),
      soma: soma,
      partida: p ? p.partida : null,
      mudar: p ? p.mudar : null,
      meses: meses,
      temSugestao: soma ? meses.some(function (m) { return m.sugestao !== null; }) : completo,
      // Só para o número que evolui no ano (peso, saldo):
      media: completo ? arredonda(p.mudar / meses.length, 2) : null,
      chegada: completo ? sugestaoDoPlano(meta, p, ano + '-12') : null,
      // Só para o número que se soma no ano (valor guardado):
      total: soma && comAlvo.length ? arredonda(comAlvo.reduce(function (t, m) { return t + m.alvo; }, 0), 2) : null,
      mesesNoTotal: comAlvo.length,
    };
  };

  L.resumoMes = function (estado, mes) {
    const contagens = estado.metas.filter(function (m) {
      return m.tipo === 'mensal' && !m.pausada;
    }).map(function (meta) {
      const feito = L.contagemMes(estado, mes, meta.id);
      const alvo = L.alvoEm(meta, mes);
      return { meta: meta, feito: feito, alvo: alvo, noAlvo: feito >= alvo };
    });
    const numeros = estado.metas.filter(function (m) {
      return m.tipo === 'numero' && !m.pausada;
    }).map(function (meta) {
      const valor = L.numeroDoMes(estado, mes, meta.id);
      const doMes = L.metaDoNumero(meta, mes); // a meta do plano do ano, se houver; senão o alvo da meta
      return {
        meta: meta,
        valor: valor,
        anterior: L.numeroAnterior(estado, meta.id, mes),
        alvo: doMes.alvo,
        doPlano: doMes.doPlano,
        partida: doMes.partida,
        noAlvo: L.numeroNoAlvo(meta, valor, doMes.alvo),
      };
    });
    return { mes: mes, contagens: contagens, numeros: numeros };
  };

  // ---------- Ano ----------

  L.registrosDoAno = function (estado, id, ano) {
    return (estado.registros[id] || []).filter(function (c) {
      return c.slice(0, 4) === String(ano);
    }).sort();
  };

  L.registrar = function (estado, id, chave) {
    (estado.registros[id] || (estado.registros[id] = [])).push(chave);
  };

  // Tira o registro mais recente daquele ano.
  L.desfazerRegistro = function (estado, id, ano) {
    const doAno = L.registrosDoAno(estado, id, ano);
    if (!doAno.length) return;
    const lista = estado.registros[id];
    lista.splice(lista.lastIndexOf(doAno[doAno.length - 1]), 1);
    if (!lista.length) delete estado.registros[id];
  };

  L.resumoAno = function (estado, ano) {
    const linhas = estado.metas.filter(function (m) {
      return m.tipo === 'anual' && !m.pausada;
    }).map(function (meta) {
      const datas = L.registrosDoAno(estado, meta.id, ano);
      return { meta: meta, datas: datas, feito: datas.length, alvo: meta.alvo, noAlvo: meta.alvo > 0 && datas.length >= meta.alvo };
    });
    // Números do mês vistos no ano: o primeiro e o último registro, e a soma.
    const numeros = estado.metas.filter(function (m) {
      return m.tipo === 'numero' && !m.pausada;
    }).map(function (meta) {
      const registros = L.mesesDoAno(ano).map(function (mes) {
        return { mes: mes, valor: L.numeroDoMes(estado, mes, meta.id) };
      }).filter(function (r) { return r.valor !== null; });
      return {
        meta: meta,
        registros: registros,
        primeiro: registros[0] || null,
        ultimo: registros[registros.length - 1] || null,
        soma: arredonda(registros.reduce(function (t, r) { return t + r.valor; }, 0), 2),
      };
    });
    return { ano: ano, linhas: linhas, numeros: numeros };
  };

  // ---------- Sonhos ----------
  // Um sonho não se marca todo dia: ele tem um prazo, passos para riscar e um dia de conquista.

  L.prazoPorId = function (id) {
    return L.PRAZOS.filter(function (p) { return p.id === id; })[0] || L.PRAZOS[0];
  };

  L.somaAnos = function (chave, n) {
    const d = L.data(chave);
    d.setFullYear(d.getFullYear() + n);
    return L.chave(d);
  };

  function idNovo(letra) {
    return letra + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
  }

  // Um mês escrito como "AAAA-MM".
  L.ehMes = function (v) {
    return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  };

  // O último dia de um mês: "2029-12" vira "2029-12-31".
  L.fimDoMes = function (mes) {
    const p = mes.split('-').map(Number);
    return L.chave(new Date(p[0], p[1], 0, 12));
  };

  // Quantos meses de calendário vão de hoje até uma data (dezembro até dezembro do ano seguinte = 12).
  function mesesAte(ate) {
    const a = L.hoje().split('-').map(Number);
    const b = ate.split('-').map(Number);
    return (b[0] - a[0]) * 12 + (b[1] - a[1]);
  }

  // A pessoa escolhe a data; o app só arruma os sonhos em três grupos, pelo tempo que falta:
  // curto (até 1 ano), médio (até 3 anos) e longo (mais de 3 anos).
  L.prazoPelaData = function (ate) {
    const meses = mesesAte(ate);
    return meses <= 12 ? 'curto' : meses <= 36 ? 'medio' : 'longo';
  };

  // Os números que a pessoa digita num sonho que tem preço. Nenhum deles vem no código:
  // valor (quanto custa), guardado (quanto já tem), taxa (% ao ano que espera render)
  // e porMes (quanto consegue guardar por mês).
  L.CAMPOS_DE_VALOR = ['valor', 'guardado', 'taxa', 'porMes'];

  L.criarSonho = function (estado, dados) {
    // "ate" é o mês escolhido ("AAAA-MM"). Sem ele, vale o prazo (curto, médio ou longo) contado de hoje.
    const ate = L.ehMes(dados.ate) ? L.fimDoMes(dados.ate) : L.somaAnos(L.hoje(), L.prazoPorId(dados.prazo).anos);
    const sonho = {
      id: idNovo('s'),
      nome: String(dados.nome || '').trim() || 'Novo sonho',
      prazo: L.prazoPelaData(ate),
      saude: L.SAUDES.some(function (s) { return s.id === dados.saude; }) ? dados.saude : null,
      criadoEm: L.hoje(),
      ate: ate, // até quando
      passos: [],
      conquistadoEm: null,
      valor: null,
      guardado: null,
      taxa: null,
      porMes: null,
    };
    estado.sonhos.push(sonho);
    return sonho;
  };

  L.sonhoPorId = function (estado, id) {
    return estado.sonhos.filter(function (s) { return s.id === id; })[0] || null;
  };

  L.apagarSonho = function (estado, id) {
    estado.sonhos = estado.sonhos.filter(function (s) { return s.id !== id; });
  };

  // A data é livre: a pessoa escolhe o mês e o ano em que quer chegar lá.
  L.mudarData = function (sonho, mes) {
    if (!L.ehMes(mes)) return false;
    sonho.ate = L.fimDoMes(mes);
    sonho.prazo = L.prazoPelaData(sonho.ate);
    return true;
  };

  L.darMaisTempo = function (sonho) {
    sonho.ate = L.somaAnos(L.hoje(), 1);
    sonho.prazo = L.prazoPelaData(sonho.ate);
  };

  // Guarda um dos números do sonho. Vazio (null) apaga o número.
  L.definirValorDoSonho = function (sonho, campo, n) {
    if (L.CAMPOS_DE_VALOR.indexOf(campo) === -1) return;
    const limite = campo === 'taxa' ? 1000 : 1e12;
    sonho[campo] = typeof n === 'number' && isFinite(n) && n >= 0 && n <= limite ? n : null;
  };

  L.conquistar = function (sonho) {
    sonho.conquistadoEm = L.hoje();
  };

  L.desfazerConquista = function (sonho) {
    sonho.conquistadoEm = null;
  };

  L.MAXIMO_DE_PASSOS = 30;

  L.adicionarPasso = function (sonho, texto) {
    texto = String(texto || '').trim().slice(0, 100);
    if (!texto || sonho.passos.length >= L.MAXIMO_DE_PASSOS) return null;
    const passo = { id: idNovo('p'), texto: texto, feito: false };
    sonho.passos.push(passo);
    return passo;
  };

  L.alternarPasso = function (sonho, idPasso) {
    sonho.passos.forEach(function (p) {
      if (p.id === idPasso) p.feito = !p.feito;
    });
  };

  L.apagarPasso = function (sonho, idPasso) {
    sonho.passos = sonho.passos.filter(function (p) { return p.id !== idPasso; });
  };

  // Quanto tempo falta até o prazo do sonho: em dias e em meses inteiros.
  L.tempoDoSonho = function (sonho) {
    const hoje = L.hoje();
    const dias = L.diasEntre(hoje, sonho.ate);
    const a = hoje.split('-').map(Number);
    const b = sonho.ate.split('-').map(Number);
    const meses = (b[0] - a[0]) * 12 + (b[1] - a[1]) - (b[2] < a[2] ? 1 : 0);
    return { dias: dias, meses: Math.max(0, meses), passou: dias < 0 };
  };

  // ---------- A conta de um sonho que tem preço ----------
  // Só faz contas com os números que a pessoa digitou. Devolve null se o sonho não tem valor.
  //
  // Sem render: o que falta, dividido pelos meses até a data.
  // Rendendo: a taxa do ano vira uma taxa do mês (juros compostos); o que já está guardado
  // rende até a data, e a conta acha o depósito mensal que completa o valor.
  // É uma estimativa: rendimento de verdade varia e não é garantido.

  const MESES_DEMAIS = 1200; // 100 anos: acima disso o app não mostra data

  // Arredonda para cima no centavo, para o plano não ficar faltando.
  function centavoAcima(n) {
    return Math.ceil(n * 100 - 1e-6) / 100;
  }

  function chegadaEm(meses) {
    if (!isFinite(meses) || meses > MESES_DEMAIS) return { meses: null, mes: null };
    return { meses: meses, mes: L.somaMeses(L.mesDe(L.hoje()), meses) };
  }

  L.contaDoSonho = function (sonho) {
    if (typeof sonho.valor !== 'number' || !(sonho.valor > 0)) return null;
    const valor = sonho.valor;
    const guardado = typeof sonho.guardado === 'number' && sonho.guardado > 0 ? sonho.guardado : 0;
    const falta = Math.max(0, arredonda(valor - guardado, 2));
    const passou = L.diasEntre(L.hoje(), sonho.ate) < 0;
    const meses = passou ? 0 : Math.max(1, mesesAte(sonho.ate));
    const taxa = typeof sonho.taxa === 'number' && sonho.taxa > 0 ? sonho.taxa : null;
    const juroDoMes = taxa ? Math.pow(1 + taxa / 100, 1 / 12) - 1 : 0;

    const conta = {
      valor: valor,
      guardado: guardado,
      falta: falta,
      porcento: Math.min(100, Math.floor((guardado / valor) * 100)),
      chegou: falta <= 0,
      passou: passou,
      meses: meses,
      taxa: taxa,
      semRender: null, // { porMes }
      rendendo: null,  // { porMes, sozinho }
      inverso: null,   // { porMes, semRender: { meses, mes }, rendendo: { meses, mes } | null }
    };
    if (conta.chegou) return conta;

    if (meses > 0) {
      conta.semRender = { porMes: centavoAcima(falta / meses) };
      if (taxa) {
        const cresce = Math.pow(1 + juroDoMes, meses);
        const aindaFalta = valor - guardado * cresce;
        conta.rendendo = aindaFalta <= 0
          ? { porMes: 0, sozinho: true } // o que já está guardado, rendendo, chega lá
          : { porMes: centavoAcima((aindaFalta * juroDoMes) / (cresce - 1)), sozinho: false };
      }
    }

    // O caminho inverso: guardando um tanto por mês, em que mês chega?
    const porMes = typeof sonho.porMes === 'number' && sonho.porMes > 0 ? sonho.porMes : null;
    if (porMes) {
      conta.inverso = {
        porMes: porMes,
        semRender: chegadaEm(Math.max(1, Math.ceil(falta / porMes - 1e-9))),
        rendendo: null,
      };
      if (taxa) {
        const base = porMes / juroDoMes;
        const n = Math.log((valor + base) / (guardado + base)) / Math.log(1 + juroDoMes);
        conta.inverso.rendendo = chegadaEm(Math.max(1, Math.ceil(n - 1e-9)));
      }
    }
    return conta;
  };

  function linhaDoSonho(sonho) {
    return {
      sonho: sonho,
      conta: L.contaDoSonho(sonho),
      tempo: L.tempoDoSonho(sonho),
      passosFeitos: sonho.passos.filter(function (p) { return p.feito; }).length,
      passosTotal: sonho.passos.length,
    };
  }

  // Tudo o que a tela Sonhos precisa: os três prazos e os conquistados (os mais recentes primeiro).
  L.resumoSonhos = function (estado) {
    const abertos = estado.sonhos.filter(function (s) { return !s.conquistadoEm; });
    return {
      total: estado.sonhos.length,
      grupos: L.PRAZOS.map(function (prazo) {
        return {
          prazo: prazo,
          sonhos: abertos.filter(function (s) { return L.prazoPelaData(s.ate) === prazo.id; }).sort(function (x, y) {
            return x.ate < y.ate ? -1 : x.ate > y.ate ? 1 : 0;
          }).map(linhaDoSonho),
        };
      }),
      conquistados: estado.sonhos.filter(function (s) { return !!s.conquistadoEm; }).sort(function (x, y) {
        return x.conquistadoEm < y.conquistadoEm ? 1 : x.conquistadoEm > y.conquistadoEm ? -1 : 0;
      }),
    };
  };

  // Um sonho para lembrar no resumo de domingo (muda a cada semana):
  // os de curto prazo e os que têm um valor para juntar.
  L.sonhoDaSemana = function (estado) {
    const curtos = estado.sonhos.filter(function (s) {
      return !s.conquistadoEm && (L.prazoPelaData(s.ate) === 'curto' || L.contaDoSonho(s) !== null);
    });
    if (!curtos.length) return null;
    const semana = Math.floor(L.diasEntre('2024-01-01', L.inicioSemana(L.hoje())) / 7);
    return linhaDoSonho(curtos[((semana % curtos.length) + curtos.length) % curtos.length]);
  };

  // ---------- Sugestões de alvo ----------
  // Se uma meta ficou abaixo do alvo nas duas últimas semanas completas,
  // o app sugere um alvo menor. É só uma sugestão: você aceita ou mantém.
  L.sugestoes = function (estado) {
    const atual = L.inicioSemana(L.hoje());
    const passada = L.somaDias(atual, -7);
    const retrasada = L.somaDias(atual, -14);

    // Semana sem nenhuma marcação (férias, app parado) não conta como meta não alcançada.
    const semanaUsada = function (inicio) {
      return L.diasDaSemana(inicio).some(function (dia) { return !!estado.marcas[dia]; });
    };
    if (!semanaUsada(passada) || !semanaUsada(retrasada)) return [];

    return estado.metas.map(function (meta) {
      if ((meta.tipo !== 'diaria' && meta.tipo !== 'semanal') || meta.pausada) return null;
      const lim = L.limitesDoAlvo(meta);
      if (meta.alvo <= lim.min) return null; // não dá para diminuir mais

      // As duas semanas só contam se foram inteiras com o alvo atual:
      // depois do primeiro uso, da criação da meta, da última mudança de alvo
      // e da última vez em que você preferiu manter o alvo.
      let desde = estado.inicio;
      const ultimaMudanca = meta.alvos && meta.alvos.length ? meta.alvos[meta.alvos.length - 1].desde : '';
      [meta.criadaEm, ultimaMudanca, estado.avisos.sugestoes[meta.id]].forEach(function (d) {
        if (d && d > desde) desde = d;
      });
      if (retrasada < desde) return null;
      if (!L.ativaNaSemana(meta, passada) || !L.ativaNaSemana(meta, retrasada)) return null;

      const feitoPassada = L.feitosNaSemana(estado, meta.id, passada);
      const feitoRetrasada = L.feitosNaSemana(estado, meta.id, retrasada);
      if (feitoPassada >= meta.alvo || feitoRetrasada >= meta.alvo) return null;

      // Sugere o melhor resultado das duas semanas (sempre menor que o alvo atual).
      const sugerido = Math.max(lim.min, Math.min(meta.alvo - 1, Math.max(feitoPassada, feitoRetrasada)));
      return { meta: meta, alvo: meta.alvo, feitos: [feitoRetrasada, feitoPassada], sugerido: sugerido };
    }).filter(Boolean);
  };

  L.aceitarSugestao = function (estado, id, novoAlvo) {
    const meta = L.metaPorId(estado, id);
    if (meta) L.mudarAlvo(meta, novoAlvo);
    delete estado.avisos.sugestoes[id];
  };

  L.manterAlvo = function (estado, id) {
    estado.avisos.sugestoes[id] = L.inicioSemana(L.hoje());
  };

  // ---------- Resumo de domingo ----------

  L.deveMostrarResumo = function (estado) {
    const hoje = L.hoje();
    if (L.diaSemana(hoje) !== 7) return false;
    if (estado.inicio === hoje) return false; // primeiro dia de uso: ainda não há semana para resumir
    if (!L.resumoSemana(estado, hoje).linhas.length) return false; // sem metas de dia ou de semana, não há o que resumir
    return estado.avisos.resumoVisto !== L.inicioSemana(hoje);
  };

  // Metas a um passo do alvo que ainda podem ser marcadas hoje.
  L.aoAlcanceHoje = function (estado) {
    const hoje = L.hoje();
    return L.resumoSemana(estado, hoje).linhas.filter(function (l) {
      return l.alvo - l.feito === 1 && L.valeNoDia(l.meta, hoje) && !L.marcada(estado, hoje, l.meta.id);
    });
  };

  // ---------- Backup ----------

  L.diasEntre = function (de, ate) {
    return Math.round((L.data(ate) - L.data(de)) / 86400000);
  };

  L.resumoDosDados = function (estado) {
    const dias = Object.keys(estado.marcas).sort();
    return {
      diasMarcados: dias.length,
      ultimoDia: dias.length ? dias[dias.length - 1] : null,
      mesesComRegistro: Object.keys(estado.meses).length,
      metas: estado.metas.length,
      sonhos: estado.sonhos.length,
    };
  };

  L.temDados = function (estado) {
    return Object.keys(estado.marcas).length > 0 || Object.keys(estado.meses).length > 0 ||
      Object.keys(estado.registros).length > 0 || estado.sonhos.length > 0;
  };

  // Lembra do backup uma vez a cada 30 dias. "Agora não" adia por mais 30 dias.
  L.DIAS_ENTRE_LEMBRETES = 30;

  L.lembreteDeBackup = function (estado) {
    const hoje = L.hoje();
    const a = estado.avisos;
    let referencia = a.ultimoBackup || estado.inicio;
    if (a.lembreteAdiado && a.lembreteAdiado > referencia) referencia = a.lembreteAdiado;
    if (L.diasEntre(referencia, hoje) < L.DIAS_ENTRE_LEMBRETES) return null;
    if (!L.temDados(estado)) return null;
    return {
      ultimo: a.ultimoBackup,
      dias: a.ultimoBackup ? L.diasEntre(a.ultimoBackup, hoje) : null,
    };
  };

  L.montarBackup = function (estado, quando) {
    return {
      app: L.ID_DO_APP,
      formato: 1,
      exportadoEm: quando || L.hoje(),
      dados: estado,
    };
  };

  // Confere se um arquivo é mesmo um backup deste app antes de aceitar.
  L.lerBackup = function (texto) {
    const erro = function (mensagem) { return { ok: false, erro: mensagem }; };
    let arquivo;
    try {
      arquivo = JSON.parse(texto);
    } catch (e) {
      return erro('Não consegui ler este arquivo. Ele não parece ser um backup deste app.');
    }
    if (arquivo && arquivo.app === 'metas2027') {
      return erro('Este arquivo é um backup do app Metas 2027, que é outro app. Ele não pode ser importado aqui.');
    }
    if (!arquivo || arquivo.app !== L.ID_DO_APP || !arquivo.dados || typeof arquivo.dados !== 'object') {
      return erro('Este arquivo não parece ser um backup deste app.');
    }
    const d = arquivo.dados;
    if (Number(d.versao) > 1) {
      return erro('Este backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.');
    }
    if (!Array.isArray(d.metas) || !d.marcas || typeof d.marcas !== 'object') {
      return erro('Este backup está incompleto e não pode ser importado.');
    }

    const tipoValido = function (t) { return L.TIPOS.some(function (x) { return x.id === t; }); };
    const saudeValida = function (s) { return L.SAUDES.some(function (x) { return x.id === s; }); };
    d.metas = d.metas.filter(function (m) {
      return m && typeof m.id === 'string' && typeof m.nome === 'string' && tipoValido(m.tipo) && saudeValida(m.saude) &&
        (typeof m.alvo === 'number' || (m.tipo === 'numero' && m.alvo === null));
    });

    // Daqui para baixo: joga fora qualquer pedaço com formato estranho,
    // para um arquivo mexido à mão não travar o app.
    const ehObjeto = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };
    const ehDia = function (v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); };

    const idsVistos = {};
    d.metas = d.metas.filter(function (m) {
      if (idsVistos[m.id]) return false;
      idsVistos[m.id] = true;
      return true;
    });
    d.metas.forEach(function (m) {
      const precisaDeDias = m.tipo === 'diaria' || m.tipo === 'semanal';
      if (Array.isArray(m.dias)) {
        m.dias = m.dias.filter(function (n) { return TODOS_OS_DIAS.indexOf(n) !== -1; });
      }
      if (precisaDeDias && (!Array.isArray(m.dias) || !m.dias.length)) m.dias = TODOS_OS_DIAS.slice();
      if (m.alvos !== undefined) {
        m.alvos = Array.isArray(m.alvos) ? m.alvos.filter(function (a) {
          return ehObjeto(a) && typeof a.desde === 'string' &&
            (typeof a.alvo === 'number' || (m.tipo === 'numero' && a.alvo === null));
        }) : [];
        if (!m.alvos.length) delete m.alvos;
      }
      if (m.pausas !== undefined) {
        m.pausas = Array.isArray(m.pausas) ? m.pausas.filter(function (p) {
          return Array.isArray(p) && ehDia(p[0]) && (p[1] === null || ehDia(p[1]));
        }) : [];
      }
      if (m.criadaEm !== undefined && !ehDia(m.criadaEm)) delete m.criadaEm;
      if (m.tipo === 'numero') {
        if (L.UNIDADES.indexOf(m.unidade) === -1) m.unidade = '';
        m.sentido = m.sentido === 'max' ? 'max' : 'min';
        m.noAno = m.noAno === 'soma' ? 'soma' : 'ultimo';
      }
      // Plano do ano: só entra o que tem o formato certo (ano, mês e números de verdade).
      const numeroBom = function (n) { return typeof n === 'number' && isFinite(n) && n >= 0 && n <= 1e12; };
      if (m.tipo === 'numero' && ehObjeto(m.planos)) {
        const planos = {};
        Object.keys(m.planos).forEach(function (ano) {
          const p = m.planos[ano];
          if (!/^\d{4}$/.test(ano) || !ehObjeto(p)) return;
          const limpo = {
            partida: numeroBom(p.partida) ? p.partida : null,
            mudar: numeroBom(p.mudar) ? p.mudar : null,
            desde: L.ehMes(p.desde) && p.desde.slice(0, 4) === ano ? p.desde : ano + '-01',
            metas: {},
          };
          if (ehObjeto(p.metas)) {
            Object.keys(p.metas).forEach(function (mes) {
              if (L.ehMes(mes) && mes.slice(0, 4) === ano && numeroBom(p.metas[mes])) limpo.metas[mes] = p.metas[mes];
            });
          }
          if (limpo.partida !== null || limpo.mudar !== null || Object.keys(limpo.metas).length) planos[ano] = limpo;
        });
        if (Object.keys(planos).length) m.planos = planos;
        else delete m.planos;
      } else {
        delete m.planos;
      }
    });

    const marcas = {};
    Object.keys(d.marcas).forEach(function (dia) {
      if (ehDia(dia) && ehObjeto(d.marcas[dia])) marcas[dia] = d.marcas[dia];
    });
    d.marcas = marcas;

    if (ehObjeto(d.meses)) {
      Object.keys(d.meses).forEach(function (mes) {
        const m = d.meses[mes];
        if (!/^\d{4}-\d{2}$/.test(mes) || !ehObjeto(m)) { delete d.meses[mes]; return; }
        if (m.feitos !== undefined) {
          const feitos = {};
          if (ehObjeto(m.feitos)) {
            Object.keys(m.feitos).forEach(function (id) {
              if (typeof m.feitos[id] === 'number' && m.feitos[id] > 0) feitos[id] = Math.floor(m.feitos[id]);
            });
          }
          if (Object.keys(feitos).length) m.feitos = feitos;
          else delete m.feitos;
        }
        if (m.numeros !== undefined) {
          const numeros = {};
          if (ehObjeto(m.numeros)) {
            Object.keys(m.numeros).forEach(function (id) {
              if (typeof m.numeros[id] === 'number' && isFinite(m.numeros[id])) numeros[id] = m.numeros[id];
            });
          }
          if (Object.keys(numeros).length) m.numeros = numeros;
          else delete m.numeros;
        }
      });
    }

    if (ehObjeto(d.registros)) {
      Object.keys(d.registros).forEach(function (id) {
        if (!Array.isArray(d.registros[id])) { delete d.registros[id]; return; }
        d.registros[id] = d.registros[id].filter(ehDia);
      });
    }

    const idsDeSonho = {};
    d.sonhos = (Array.isArray(d.sonhos) ? d.sonhos : []).filter(function (s) {
      if (!ehObjeto(s) || typeof s.id !== 'string' || typeof s.nome !== 'string' || idsDeSonho[s.id]) return false;
      if (!L.PRAZOS.some(function (p) { return p.id === s.prazo; }) || !ehDia(s.criadoEm) || !ehDia(s.ate)) return false;
      idsDeSonho[s.id] = true;
      return true;
    });
    d.sonhos.forEach(function (s) {
      if (!saudeValida(s.saude)) s.saude = null;
      if (!ehDia(s.conquistadoEm)) s.conquistadoEm = null;
      // Os números do sonho só valem se forem números de verdade, e não negativos.
      L.CAMPOS_DE_VALOR.forEach(function (campo) {
        const n = s[campo];
        const limite = campo === 'taxa' ? 1000 : 1e12;
        s[campo] = typeof n === 'number' && isFinite(n) && n >= 0 && n <= limite ? n : null;
      });
      s.passos = (Array.isArray(s.passos) ? s.passos : []).filter(function (p) {
        return ehObjeto(p) && typeof p.id === 'string' && typeof p.texto === 'string';
      }).map(function (p) {
        return { id: p.id, texto: p.texto, feito: !!p.feito };
      });
    });

    if (!ehDia(d.inicio)) delete d.inicio;

    const dados = L.completar(d);
    return {
      ok: true,
      dados: dados,
      exportadoEm: typeof arquivo.exportadoEm === 'string' && ehDia(arquivo.exportadoEm.slice(0, 10)) ? arquivo.exportadoEm.slice(0, 10) : null,
      resumo: L.resumoDosDados(dados),
    };
  };

  // ---------- Números digitados ----------
  // Aceita "1.500,00", "1500", "98,5" e "98.5". Devolve null se estiver vazio.
  L.interpretarNumero = function (texto) {
    let t = String(texto === null || texto === undefined ? '' : texto).replace(/[^\d.,]/g, '');
    if (!/\d/.test(t)) return null;
    if (t.indexOf(',') !== -1) t = t.replace(/\./g, '').replace(',', '.').replace(/,/g, '');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const n = parseFloat(t);
    return isFinite(n) ? arredonda(n, 2) : null;
  };

  global.Logica = L;
})(typeof window !== 'undefined' ? window : globalThis);
