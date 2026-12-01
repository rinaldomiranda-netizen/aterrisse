/* Monitoramento das empresas: desenho dos cartões (30/11/2026, pedido do Rinaldo).
   O MESMO arquivo é usado na Área RMD do Pede Sul (js/rmd.js) e no app RMD Empresas (rmd-vendas).
   Se mudar aqui, copie para ALFA\vendas\app\monitor-visual.js.
   Mostra: clientes (pessoas e aberturas), horários de mais acesso, uso da equipe da loja e a AVALIAÇÃO DO TESTE GRÁTIS
   (se a empresa que ganhou o teste está usando; se não está, aparece o botão de bloquear). */
(function () {
  'use strict';
  var COR = { bom: 'var(--ok, var(--bom, #1f8a4c))', meio: '#ca8a04', atencao: '#d97706', ruim: 'var(--erro, var(--ruim, #c0262d))', parado: 'var(--texto-2, var(--tx2, #6b7a86))' };
  var CINZA = 'var(--texto-2, var(--tx2, #6b7a86))';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function haQuanto(iso) {
    if (!iso) return 'nunca';
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'agora';
    if (m < 60) return 'há ' + m + ' min';
    var h = Math.round(m / 60);
    if (h < 24) return 'há ' + h + ' h';
    var d = Math.round(h / 24);
    return 'há ' + d + (d === 1 ? ' dia' : ' dias');
  }
  function horasDesde(iso) { return iso ? (Date.now() - new Date(iso).getTime()) / 3600000 : Infinity; }
  function maisRecente(l) { return l.filter(Boolean).sort().pop() || null; }
  function dataBr(iso) { var d = new Date(iso); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2); }

  function situacao(l) {
    var p = l.paginas || {}, eq = l.equipe || {};
    var equipe = maisRecente([eq.ultimo, p.painel && p.painel.ultimo, p.cozinha && p.cozinha.ultimo, p.entregador && p.entregador.ultimo]);
    var tudo = maisRecente([equipe, p.cardapio && p.cardapio.ultimo, l.ultimo_pedido]);
    if (!l.liberada) return { cor: 'ruim', icone: '🔴', txt: 'Bloqueada' };
    if (l.erros_abertos > 0) return { cor: 'atencao', icone: '🟠', txt: 'Com erro (' + l.erros_abertos + ')' };
    if (horasDesde(equipe) < 24 || horasDesde(l.ultimo_pedido) < 24) return { cor: 'bom', icone: '🟢', txt: 'Funcionando hoje' };
    if (horasDesde(tudo) < 24 * 7) return { cor: 'meio', icone: '🟡', txt: 'Pouco movimento' };
    return { cor: 'parado', icone: '⚪', txt: tudo ? 'Parada há mais de 7 dias' : 'Ainda sem registro' };
  }

  // Prazo do acesso enviado ao dono (01/12/2026): passou do prazo, o servidor bloqueia a loja sozinho.
  function faltam(iso) {
    var h = (new Date(iso).getTime() - Date.now()) / 3600000;
    if (h < 1) return 'menos de 1 hora';
    if (h < 48) return Math.round(h) + ' horas';
    return Math.round(h / 24) + ' dias';
  }
  function prazoLoja(l) {
    if (!l.acesso_ate) return null;
    var quando = dataHoraBr(l.acesso_ate);
    if (new Date(l.acesso_ate).getTime() > Date.now()) return { cor: 'meio', txt: '⏳ Prazo até ' + quando + ' (faltam ' + faltam(l.acesso_ate) + ')' };
    return { cor: 'ruim', txt: '⏳ Prazo acabou em ' + quando + (l.liberada ? ' · bloqueia em até 10 min' : ' · bloqueada sozinha') };
  }
  function emTeste(l) { return l.plano === 'cortesia' || l.modo !== 'real'; }

  // Avaliação do teste grátis: a equipe da loja (dono, caixa, cozinha, entregador) está entrando no sistema?
  function avaliacaoTeste(l, inicioHoras) {
    if (!emTeste(l)) return null;
    var eq = l.equipe || {};
    var desde = maisRecente([l.criada_em, inicioHoras ? inicioHoras + 'T12:00:00Z' : null]) || l.criada_em;
    var dias = Math.max(0, Math.floor(horasDesde(desde) / 24));
    var liberadaHa = Math.max(0, Math.floor(horasDesde(l.criada_em) / 24));
    var base = 'Liberada há ' + liberadaHa + (liberadaHa === 1 ? ' dia' : ' dias') + (l.plano === 'cortesia' ? ' (cortesia)' : ' (em teste)') + '. ';
    if (!l.liberada) return { cor: 'ruim', txt: 'Bloqueada', det: base + (l.motivo_suspensao ? 'Motivo: ' + l.motivo_suspensao : ''), bloquear: false };
    if (!eq.dias_30) {
      if (dias < 2) return { cor: 'parado', txt: 'Acompanhando', det: base + 'O uso da equipe começou a ser contado agora; espere 2 ou 3 dias para avaliar.', bloquear: false };
      return { cor: 'ruim', txt: 'Não está testando', det: base + 'Ninguém da loja entrou no sistema nos últimos ' + Math.min(dias, 30) + ' dias.', bloquear: true };
    }
    if (!eq.dias_7) return { cor: 'atencao', txt: 'Parou de usar', det: base + 'Último uso da equipe ' + haQuanto(eq.ultimo) + '.', bloquear: true };
    if (dias < 3) return { cor: 'bom', txt: 'Começou a testar', det: base + 'A equipe já entrou no sistema. Último uso ' + haQuanto(eq.ultimo) + '.', bloquear: false };
    if (eq.dias_7 <= 2) return { cor: 'meio', txt: 'Testando pouco', det: base + 'A equipe usou em ' + eq.dias_7 + ' dos últimos 7 dias. Último uso ' + haQuanto(eq.ultimo) + '.', bloquear: false };
    return { cor: 'bom', txt: 'Está usando', det: base + 'A equipe usou em ' + eq.dias_7 + ' dos últimos 7 dias. Último uso ' + haQuanto(eq.ultimo) + '.', bloquear: false };
  }

  // Gráfico de 24 barras (0h a 23h, últimos 30 dias) + horário de pico em palavras
  function grafico(horas, titulo, cor) {
    horas = (horas || []).map(Number);
    var total = horas.reduce(function (a, b) { return a + b; }, 0);
    if (!total) return '<p style="font-size:13px;color:' + CINZA + ';margin:6px 0 0">' + esc(titulo) + ': ainda sem dados.</p>';
    var max = Math.max.apply(null, horas);
    var top = horas.map(function (v, h) { return [v, h]; }).filter(function (x) { return x[0] > 0; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).slice(0, 3)
      .map(function (x) { return x[1] + 'h'; });
    var barras = horas.map(function (v, h) {
      var alt = v ? Math.max(6, Math.round(v / max * 100)) : 2;
      return '<span title="' + h + 'h: ' + v + '" style="flex:1;min-width:0;height:' + alt + '%;background:' + (v ? cor : 'var(--linha, #dbe2e8)') + ';border-radius:3px 3px 0 0"></span>';
    }).join('');
    var marcas = [0, 6, 12, 18, 23].map(function (h) { return '<span style="position:absolute;left:' + (h / 24 * 100 + 1.5) + '%;transform:translateX(-50%)">' + h + 'h</span>'; }).join('');
    return '<div style="margin-top:8px" role="img" aria-label="' + esc(titulo + '. Horários com mais movimento: ' + top.join(', ')) + '">' +
      '<div style="font-size:13px;font-weight:700">' + esc(titulo) + ' <span style="font-weight:500;color:' + CINZA + '">· mais movimento: ' + esc(top.join(', ')) + '</span></div>' +
      '<div style="display:flex;align-items:flex-end;gap:2px;height:56px;margin-top:4px">' + barras + '</div>' +
      '<div style="position:relative;height:16px;font-size:11px;color:' + CINZA + '">' + marcas + '</div></div>';
  }

  function linha(p, k, nome) {
    var x = p[k] || {};
    return '<li>' + nome + ': <b>' + (x.hoje || 0) + '</b> hoje · ' + (x.semana || 0) + ' na semana · ' + esc(haQuanto(x.ultimo)) + '</li>';
  }

  // opcoes: { inicioHoras, endereco (site próprio), botoes: true para mostrar Bloquear/Desbloquear }
  function cartao(l, opcoes) {
    opcoes = opcoes || {};
    var s = situacao(l), p = l.paginas || {}, eq = l.equipe || {}, o = l.origens || {}, c = p.cardapio || {};
    var av = avaliacaoTeste(l, opcoes.inicioHoras);
    var h = '<article class="mon-cartao" style="background:var(--sup, var(--cartao, #fff));border:1px solid var(--linha, #dbe2e8);border-left:6px solid ' + COR[s.cor] + ';border-radius:16px;padding:14px 16px;margin:0 0 12px;min-width:0">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:18px">' + esc(l.nome) + '</b>' +
      '<span style="font-weight:800;font-size:13px;color:' + COR[s.cor] + '">' + s.icone + ' ' + esc(s.txt) + '</span></div>' +
      '<div style="font-size:13px;color:' + CINZA + '">' + (l.vitrine ? (opcoes.endereco ? 'Coletivo e individual · na vitrine do Pede Sul e com site próprio' : 'Coletivo · na vitrine do Pede Sul') : 'Individual · sistema próprio, fora da vitrine') +
      (l.modo === 'real' ? ' · vendendo de verdade' : ' · em teste') + (l.aberto === false ? ' · marcada FECHADA no painel' : '') + '</div>' +
      (opcoes.endereco ? '<div style="font-size:13px">Site próprio: <a href="' + esc(opcoes.endereco) + '" target="_blank" rel="noopener">' + esc(opcoes.endereco.replace(/^https:\/\//, '').replace(/\/$/, '')) + '</a>' + (opcoes.siteSituacao ? ' · ' + opcoes.siteSituacao : '') + '</div>' : '');
    var pz = prazoLoja(l);
    if (pz) h += '<div style="margin-top:8px;font-weight:700;font-size:14px;color:' + COR[pz.cor] + '">' + esc(pz.txt) + '</div>';
    if (av) {
      h += '<div style="margin-top:10px;border-radius:12px;padding:10px 12px;border:1px solid ' + COR[av.cor] + '">' +
        '<b style="color:' + COR[av.cor] + '">🧪 Teste grátis: ' + esc(av.txt) + '</b><div style="font-size:13px">' + esc(av.det) + '</div>' +
        (opcoes.botoes && av.bloquear ? '<button type="button" class="btn btn-linha btn-peq" data-acao="mon-bloquear" data-slug="' + esc(l.slug) + '" data-nome="' + esc(l.nome) + '" style="margin-top:8px">🚫 Bloquear esta empresa</button>' : '') + '</div>';
    }
    if (opcoes.botoes && !l.liberada) {
      h += '<button type="button" class="btn btn-linha btn-peq" data-acao="mon-desbloquear" data-slug="' + esc(l.slug) + '" data-nome="' + esc(l.nome) + '" style="margin-top:8px">✅ Desbloquear</button>';
    }
    h += '<div style="margin-top:10px;font-weight:800;font-size:14px">👥 Clientes (quem abre o cardápio para pedir)</div><ul style="margin:4px 0 0;padding-left:18px;font-size:14px">' +
      '<li><b>' + (c.pessoas_hoje || 0) + '</b> pessoa(s) hoje · ' + (c.pessoas_semana || 0) + ' na semana (cada aparelho conta 1 vez por dia)</li>' +
      '<li>' + (c.hoje || 0) + ' abertura(s) hoje · ' + (c.semana || 0) + ' na semana · última ' + esc(haQuanto(c.ultimo)) + '</li>' +
      '<li>🧾 Pedidos: <b>' + (l.pedidos_hoje || 0) + '</b> hoje · ' + (l.pedidos_semana || 0) + ' na semana · último ' + esc(haQuanto(l.ultimo_pedido)) + '</li></ul>' +
      grafico(l.horas_clientes, 'Horários dos clientes (30 dias)', '#e8542a');
    h += '<div style="margin-top:12px;font-weight:800;font-size:14px">🏪 Equipe da loja (dono, caixa, cozinha, entregador)</div><ul style="margin:4px 0 0;padding-left:18px;font-size:14px">' +
      '<li>Usou o sistema em <b>' + (eq.dias_7 || 0) + '</b> dos últimos 7 dias · ' + (eq.dias_30 || 0) + ' dos últimos 30 · último uso ' + esc(haQuanto(eq.ultimo)) + '</li>' +
      '<li>Entradas com usuário e senha na semana: painel ' + ((p.painel || {}).entradas_semana || 0) + ' · cozinha ' + ((p.cozinha || {}).entradas_semana || 0) + ' · entregador ' + ((p.entregador || {}).entradas_semana || 0) + '</li>' +
      linha(p, 'painel', '🖥️ Painel aberto') + linha(p, 'cozinha', '👨‍🍳 Cozinha aberta') + linha(p, 'entregador', '🛵 Entregador aberto') + '</ul>' +
      grafico(l.horas_equipe, 'Horários de uso da equipe (30 dias)', '#0e7c86');
    if (l.erros_abertos) {
      var meus = (opcoes.erros || []).filter(function (e) { return e.loja === l.slug; });
      h += '<div style="margin-top:12px;font-weight:800;font-size:14px;color:' + COR.ruim + '">🛠️ ' + l.erros_abertos + ' erro(s) em aberto · último ' + esc(haQuanto(l.ultimo_erro)) + '</div>' +
        (meus.length ? '<div style="margin-top:6px">' + meus.map(function (e) { return htmlErro(e, null, { botoes: opcoes.botoes }); }).join('') + '</div>'
          : '<p style="font-size:13px;color:' + CINZA + ';margin:4px 0 0">A explicação de cada erro aparece em "Erros para corrigir", logo abaixo do relatório.</p>');
    }
    if (o.proprio || o['pede-sul']) h += '<p style="font-size:12px;color:' + CINZA + ';margin:8px 0 0">Aberturas da semana: ' + (o.proprio || 0) + ' pelo endereço próprio · ' + (o['pede-sul'] || 0) + ' pelo Pede Sul</p>';
    return h + '</article>';
  }

  function vitrine(v) {
    v = v || {};
    return '<article class="mon-cartao" style="background:var(--sup, var(--cartao, #fff));border:1px solid var(--linha, #dbe2e8);border-left:6px solid #0e7c86;border-radius:16px;padding:14px 16px;margin:0 0 12px">' +
      '<b style="font-size:18px">🏖️ Vitrine do Pede Sul (coletivo)</b><ul style="margin:6px 0 0;padding-left:18px;font-size:14px">' +
      '<li><b>' + (v.pessoas_hoje || 0) + '</b> pessoa(s) hoje · ' + (v.pessoas_semana || 0) + ' na semana</li>' +
      '<li>' + (v.hoje || 0) + ' abertura(s) hoje · ' + (v.ontem || 0) + ' ontem · ' + (v.semana || 0) + ' na semana · última ' + esc(haQuanto(v.ultimo)) + '</li></ul>' +
      grafico(v.horas, 'Horários da vitrine (30 dias)', '#e8542a') + '</article>';
  }

  function ordenar(lojas, inicioHoras) {
    var peso = function (l) {
      var av = avaliacaoTeste(l, inicioHoras), s = situacao(l);
      if (av && av.bloquear) return 0;
      return { ruim: 1, atencao: 2, parado: 3, meio: 4, bom: 5 }[s.cor];
    };
    return lojas.slice().sort(function (a, b) { return peso(a) - peso(b) || a.nome.localeCompare(b.nome); });
  }

  function nota(inicio) {
    return 'Contagem de pessoas, horários e uso da equipe desde ' + (inicio ? dataBr(inicio + 'T12:00:00Z') : 'hoje') + '. Nada da pessoa é guardado (nem nome, telefone ou aparelho): só as somas.';
  }

  // Relatório de acessos (pedido do Rinaldo, 30/11/2026): uma tabela com todas as empresas, para ver de uma vez
  // quantas pessoas entraram e se a loja está usando o sistema. Os detalhes ficam nos cartões.
  function dadosRelatorio(m) {
    var inicio = m.inicio_horas;
    return ordenar(m.lojas || [], inicio).map(function (l) {
      var c = (l.paginas || {}).cardapio || {}, eq = l.equipe || {}, av = avaliacaoTeste(l, inicio);
      return { nome: l.nome, pHoje: c.pessoas_hoje || 0, vHoje: c.hoje || 0, pSemana: c.pessoas_semana || 0, ped: l.pedidos_hoje || 0, pedSemana: l.pedidos_semana || 0,
        dias: eq.dias_7 || 0, ultimo: haQuanto(eq.ultimo), teste: av ? av.txt : (l.liberada === false ? 'Bloqueada' : 'Cliente pagante'), alerta: !!(av && av.bloquear), bloqueada: l.liberada === false, erros: l.erros_abertos || 0, prazo: prazoLoja(l) };
    });
  }
  function relatorio(m) {
    var v = m.vitrine || {}, linhas = dadosRelatorio(m);
    var th = 'style="text-align:left;padding:8px 6px;font-size:12px;color:' + CINZA + ';font-weight:700;border-bottom:1px solid var(--linha, #dbe2e8)"';
    var td = 'style="padding:8px 5px;border-bottom:1px solid var(--linha, #dbe2e8);vertical-align:top;font-size:14px"';
    var h = '<p style="font-size:13px;color:' + CINZA + ';margin:0 0 6px">Clientes = pessoas diferentes que abriram o cardápio (cada aparelho conta 1 vez por dia). Loja usou = dias em que o dono ou a equipe entrou no sistema.</p>' +
      '<div style="overflow-x:auto;border:1px solid var(--linha, #dbe2e8);border-radius:14px;background:var(--sup, var(--cartao, #fff))">' +
      '<table style="border-collapse:collapse;width:100%">' +
      '<thead><tr><th ' + th + '>Empresa</th><th ' + th + '>Clientes hoje</th><th ' + th + '>Clientes 7 dias</th><th ' + th + '>Pedidos</th><th ' + th + '>Loja usou</th></tr></thead><tbody>' +
      '<tr><td ' + td + '><b>🏖️ Vitrine do Pede Sul</b></td><td ' + td + '><b>' + (v.pessoas_hoje || 0) + '</b><br><small>' + (v.hoje || 0) + ' visita(s)</small></td><td ' + td + '>' + (v.pessoas_semana || 0) + '</td><td ' + td + '>—</td><td ' + td + '>—</td></tr>';
    h += linhas.map(function (x) {
      return '<tr' + (x.alerta ? ' style="background:rgba(192,38,45,.08)"' : '') + '><td ' + td + '><b>' + esc(x.nome) + '</b><br><small style="color:' + (x.alerta ? COR.ruim : CINZA) + '">' + esc(x.teste) + '</small>' + (x.prazo ? '<br><small style="color:' + COR[x.prazo.cor] + ';font-weight:700">' + esc(x.prazo.txt) + '</small>' : '') + (x.erros ? '<br><small style="color:' + COR.ruim + ';font-weight:700">🛠️ ' + x.erros + ' erro(s), veja abaixo</small>' : '') + '</td>' +
        '<td ' + td + '><b>' + x.pHoje + '</b><br><small>' + x.vHoje + ' visita(s)</small></td>' +
        '<td ' + td + '>' + x.pSemana + '</td>' +
        '<td ' + td + '><b>' + x.ped + '</b> hoje<br><small>' + x.pedSemana + ' em 7 dias</small></td>' +
        '<td ' + td + '><b>' + x.dias + '/7</b> dias<br><small>' + esc(x.ultimo) + '</small></td></tr>';
    }).join('');
    return h + '</tbody></table></div>';
  }
  // o mesmo relatório em texto simples, para mandar pelo WhatsApp ou guardar
  function relatorioTexto(m) {
    var d = new Date(), v = m.vitrine || {};
    var t = ['📊 Relatório de acessos RMD · ' + ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2), '',
      '🏖️ Vitrine do Pede Sul: ' + (v.pessoas_hoje || 0) + ' pessoa(s) hoje (' + (v.hoje || 0) + ' visitas) · ' + (v.pessoas_semana || 0) + ' na semana'];
    dadosRelatorio(m).forEach(function (x) {
      t.push('', (x.alerta ? '⚠️ ' : '') + x.nome + ' (' + x.teste + ')' + (x.erros ? ' · 🛠️ ' + x.erros + ' erro(s)' : '') + (x.prazo ? ' · ' + x.prazo.txt : ''),
        '  Clientes: ' + x.pHoje + ' pessoa(s) hoje (' + x.vHoje + ' visitas) · ' + x.pSemana + ' na semana',
        '  Pedidos: ' + x.ped + ' hoje · ' + x.pedSemana + ' na semana',
        '  A loja usou o sistema: ' + x.dias + ' de 7 dias · último uso ' + x.ultimo);
    });
    return t.concat(errosTexto(m)).join('\n');
  }

  // ------------------------------------------------------------ erros explicados (pedido do Rinaldo, 01/12/2026)
  // "Só diz 2 erros, mas não diz o que é": cada erro aparece com ONDE foi, O QUE aconteceu em palavras simples,
  // quando, quantas vezes e o detalhe técnico (para corrigir). A lista vem de pedesul_rmd_erros (só a conta da RMD vê).
  var PAGINAS = { 'painel': 'Painel da loja (dono e caixa)', 'loja': 'Cardápio do cliente', 'index': 'Cardápio do cliente', 'cardapio': 'Cardápio do cliente',
    'cozinha': 'Tela da cozinha', 'entregador': 'Tela do entregador', 'servidor': 'Servidor (banco da nuvem)', 'rmd': 'Área RMD', 'vitrine': 'Vitrine do Pede Sul' };
  var TELAS = { Inicio: 'Início', Pedidos: 'Pedidos', Cozinha: 'Cozinha', Entregas: 'Entregas', Minhas: 'Minhas entregas', Cardapio: 'Cardápio', Horarios: 'Horários',
    Loja: 'Dados da loja', Qr: 'QR Code', Relatorios: 'Relatórios', Equipe: 'Equipe', Post: 'Post do dia', Caixa: 'Caixa', Mesas: 'Mesas', Clientes: 'Clientes' };
  function dataHoraBr(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + ' às ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function explicarErro(e) {
    var pag = String(e.pagina || '').replace(/\.html?$/, '').replace(/^.*\//, '').toLowerCase();
    var onde = PAGINAS[pag] || (e.pagina ? 'Página ' + e.pagina : 'Sistema');
    var tela = /at tela([A-Z][A-Za-z]*)/.exec(e.detalhe || '');
    if (tela) onde += ' → tela "' + (TELAS[tela[1]] || tela[1]) + '"';
    var msg = String(e.mensagem || ''), oque;
    if (/Cannot read propert|undefined is not an object|null is not an object|is undefined|is null/i.test(msg))
      oque = 'A tela abriu antes de as informações chegarem do servidor (a internet falhou ou demorou naquele momento) e ficou em branco ou travada.';
    else if (/Failed to fetch|NetworkError|Load failed|network|Sem conexão|timeout|tempo/i.test(msg))
      oque = 'O aparelho ficou sem internet ou o servidor não respondeu a tempo.';
    else if (/^Erro 5\d\d em /.test(msg))
      oque = 'O servidor deu falha ao fazer a operação "' + msg.replace(/^Erro 5\d\d em (pedesul_)?/, '').replace(/_/g, ' ') + '".';
    else if (/is not a function|is not defined|Unexpected token|SyntaxError/i.test(msg))
      oque = 'Uma parte do programa não carregou direito (pode ser uma versão antiga guardada no aparelho).';
    else oque = 'Erro no programa: ' + msg.replace(/^Promessa recusada: /, '');
    return { onde: onde, oque: oque };
  }
  function nomeDaLoja(m, slug) {
    if (!slug) return 'Plataforma Pede Sul';
    var l = ((m && m.lojas) || []).filter(function (x) { return x.slug === slug; })[0];
    return l ? l.nome : slug;
  }
  function htmlErro(e, m, opcoes) {
    var x = explicarErro(e);
    return '<div style="border:1px solid var(--linha, #dbe2e8);border-left:5px solid ' + COR.ruim + ';border-radius:12px;padding:10px 12px;margin:0 0 8px;background:var(--sup, var(--cartao, #fff))">' +
      (opcoes.comLoja ? '<b>' + esc(nomeDaLoja(m, e.loja)) + '</b><br>' : '') +
      '<div style="font-size:14px">📍 <b>Onde:</b> ' + esc(x.onde) + '</div>' +
      '<div style="font-size:14px">❓ <b>O que aconteceu:</b> ' + esc(x.oque) + '</div>' +
      '<div style="font-size:13px;color:' + CINZA + '">🕒 ' + esc(dataHoraBr(e.ultimo_em)) + ' · ' + (e.vezes || 1) + (Number(e.vezes) === 1 ? ' vez' : ' vezes') +
      (e.primeiro_em && e.vezes > 1 ? ' (a primeira em ' + esc(dataHoraBr(e.primeiro_em)) + ')' : '') + '</div>' +
      '<details style="margin-top:4px;font-size:12px"><summary style="cursor:pointer;color:' + CINZA + '">Detalhe técnico (para quem vai corrigir)</summary>' +
      '<pre style="white-space:pre-wrap;word-break:break-word;margin:4px 0 0;color:' + CINZA + '">' + esc(e.mensagem) + (e.detalhe ? '\n' + esc(String(e.detalhe).replace(/ \| /g, '\n')) : '') + '</pre></details>' +
      (opcoes.botoes ? '<button type="button" class="btn btn-linha btn-peq bt" data-acao="mon-erro-ok" data-id="' + esc(e.id) + '" style="margin-top:8px">✅ Já foi corrigido</button>' : '') + '</div>';
  }
  // lista de todos os erros em aberto (m.erros), para ficar logo abaixo do relatório
  function errosHtml(m, opcoes) {
    opcoes = opcoes || {};
    var lista = (m && m.erros) || null;
    if (!lista) return '';
    var h = '<h3 style="margin:16px 0 6px">🛠️ Erros para corrigir (' + lista.length + ')</h3>';
    if (!lista.length) return h + '<p style="font-size:14px;color:' + COR.bom + ';margin:0">✅ Nenhum erro em aberto. Tudo funcionando.</p>';
    return h + '<p style="font-size:13px;color:' + CINZA + ';margin:0 0 6px">As páginas das empresas avisam sozinhas quando algo dá errado. Depois de corrigido, toque em "Já foi corrigido"; se acontecer de novo, ele volta para a lista.</p>' +
      lista.map(function (e) { return htmlErro(e, m, { comLoja: true, botoes: opcoes.botoes }); }).join('');
  }
  function errosTexto(m) {
    var lista = (m && m.erros) || [];
    if (!lista.length) return [];
    var t = ['', '🛠️ Erros para corrigir: ' + lista.length];
    lista.forEach(function (e) {
      var x = explicarErro(e);
      t.push('• ' + nomeDaLoja(m, e.loja) + ' · ' + x.onde, '  ' + x.oque, '  ' + dataHoraBr(e.ultimo_em) + ' · ' + (e.vezes || 1) + 'x');
    });
    return t;
  }

  window.RmdMonitorVisual = { cartao: cartao, vitrine: vitrine, situacao: situacao, avaliacaoTeste: avaliacaoTeste, grafico: grafico, ordenar: ordenar, haQuanto: haQuanto, nota: nota,
    relatorio: relatorio, relatorioTexto: relatorioTexto, errosHtml: errosHtml, explicarErro: explicarErro, prazoLoja: prazoLoja, dataHoraBr: dataHoraBr, faltam: faltam };
})();
