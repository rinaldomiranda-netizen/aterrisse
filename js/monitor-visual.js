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
    var h = '<article class="mon-cartao" style="background:var(--sup, var(--superficie, #fff));border:1px solid var(--linha, #dbe2e8);border-left:6px solid ' + COR[s.cor] + ';border-radius:16px;padding:14px 16px;margin:0 0 12px;min-width:0">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:18px">' + esc(l.nome) + '</b>' +
      '<span style="font-weight:800;font-size:13px;color:' + COR[s.cor] + '">' + s.icone + ' ' + esc(s.txt) + '</span></div>' +
      '<div style="font-size:13px;color:' + CINZA + '">' + (l.vitrine ? (opcoes.endereco ? 'Coletivo e individual · na vitrine do Pede Sul e com site próprio' : 'Coletivo · na vitrine do Pede Sul') : 'Individual · sistema próprio, fora da vitrine') +
      (l.modo === 'real' ? ' · vendendo de verdade' : ' · em teste') + (l.aberto === false ? ' · marcada FECHADA no painel' : '') + '</div>' +
      (opcoes.endereco ? '<div style="font-size:13px">Site próprio: <a href="' + esc(opcoes.endereco) + '" target="_blank" rel="noopener">' + esc(opcoes.endereco.replace(/^https:\/\//, '').replace(/\/$/, '')) + '</a>' + (opcoes.siteSituacao ? ' · ' + opcoes.siteSituacao : '') + '</div>' : '');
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
    if (l.erros_abertos) h += '<p style="font-size:13px;color:' + COR.ruim + ';margin:8px 0 0">🛠️ ' + l.erros_abertos + ' erro(s) em aberto · último ' + esc(haQuanto(l.ultimo_erro)) + '</p>';
    if (o.proprio || o['pede-sul']) h += '<p style="font-size:12px;color:' + CINZA + ';margin:8px 0 0">Aberturas da semana: ' + (o.proprio || 0) + ' pelo endereço próprio · ' + (o['pede-sul'] || 0) + ' pelo Pede Sul</p>';
    return h + '</article>';
  }

  function vitrine(v) {
    v = v || {};
    return '<article class="mon-cartao" style="background:var(--sup, var(--superficie, #fff));border:1px solid var(--linha, #dbe2e8);border-left:6px solid #0e7c86;border-radius:16px;padding:14px 16px;margin:0 0 12px">' +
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
        dias: eq.dias_7 || 0, ultimo: haQuanto(eq.ultimo), teste: av ? av.txt : (l.liberada === false ? 'Bloqueada' : 'Cliente pagante'), alerta: !!(av && av.bloquear), bloqueada: l.liberada === false };
    });
  }
  function relatorio(m) {
    var v = m.vitrine || {}, linhas = dadosRelatorio(m);
    var th = 'style="text-align:left;padding:8px 6px;font-size:12px;color:' + CINZA + ';font-weight:700;border-bottom:1px solid var(--linha, #dbe2e8)"';
    var td = 'style="padding:8px 5px;border-bottom:1px solid var(--linha, #dbe2e8);vertical-align:top;font-size:14px"';
    var h = '<p style="font-size:13px;color:' + CINZA + ';margin:0 0 6px">Clientes = pessoas diferentes que abriram o cardápio (cada aparelho conta 1 vez por dia). Loja usou = dias em que o dono ou a equipe entrou no sistema.</p>' +
      '<div style="overflow-x:auto;border:1px solid var(--linha, #dbe2e8);border-radius:14px;background:var(--sup, var(--superficie, #fff))">' +
      '<table style="border-collapse:collapse;width:100%">' +
      '<thead><tr><th ' + th + '>Empresa</th><th ' + th + '>Clientes hoje</th><th ' + th + '>Clientes 7 dias</th><th ' + th + '>Pedidos</th><th ' + th + '>Loja usou</th></tr></thead><tbody>' +
      '<tr><td ' + td + '><b>🏖️ Vitrine do Pede Sul</b></td><td ' + td + '><b>' + (v.pessoas_hoje || 0) + '</b><br><small>' + (v.hoje || 0) + ' visita(s)</small></td><td ' + td + '>' + (v.pessoas_semana || 0) + '</td><td ' + td + '>—</td><td ' + td + '>—</td></tr>';
    h += linhas.map(function (x) {
      return '<tr' + (x.alerta ? ' style="background:rgba(192,38,45,.08)"' : '') + '><td ' + td + '><b>' + esc(x.nome) + '</b><br><small style="color:' + (x.alerta ? COR.ruim : CINZA) + '">' + esc(x.teste) + '</small></td>' +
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
      t.push('', (x.alerta ? '⚠️ ' : '') + x.nome + ' (' + x.teste + ')',
        '  Clientes: ' + x.pHoje + ' pessoa(s) hoje (' + x.vHoje + ' visitas) · ' + x.pSemana + ' na semana',
        '  Pedidos: ' + x.ped + ' hoje · ' + x.pedSemana + ' na semana',
        '  A loja usou o sistema: ' + x.dias + ' de 7 dias · último uso ' + x.ultimo);
    });
    return t.join('\n');
  }

  window.RmdMonitorVisual = { cartao: cartao, vitrine: vitrine, situacao: situacao, avaliacaoTeste: avaliacaoTeste, grafico: grafico, ordenar: ordenar, haQuanto: haQuanto, nota: nota,
    relatorio: relatorio, relatorioTexto: relatorioTexto };
})();
