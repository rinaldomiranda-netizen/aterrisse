/* Pede Sul — área do desenvolvedor RMD (a parte da RMD na plataforma).
   Cria lojas, libera ou suspende, escolhe se a loja aparece na vitrine do Pede Sul ou funciona como sistema individual
   (marca e endereço próprios), liga os recursos do plano de cada uma, cria o primeiro acesso do dono e cuida das
   propagandas da faixa da vitrine.
   NÃO mostra vendas, valores, pedidos nem dados de clientes: são de cada loja (o banco também não entrega isso à RMD).
   Com o banco: entrada com a conta de desenvolvedor (usuário ou e-mail + senha).
   Modo demonstração: a senha do desenvolvedor é criada neste navegador e tudo fica só neste aparelho. */
(function () {
  'use strict';
  var N = window.AterrisseNucleo, P = window.PedeSulPlataforma, B = window.AterrisseBackend;
  var esc = N.escaparHtml;
  function $(s) { return document.querySelector(s); }

  var api = B.criar(Object.assign({}, window.ATERRISSE_CONFIG || {}, { LOJA: 'rmd', VITRINE: false }));
  var COM_BANCO = api.modo === 'supabase';
  var SENHA_TESTE = (window.ATERRISSE_CONFIG && window.ATERRISSE_CONFIG.SENHA_TESTE) || '123456';
  var PLANOS = window.RmdPlanos.PLANOS, PROMO = window.RmdPlanos.PROMOCAO;
  var MERCADO = [
    ['iFood (Plano Básico, a loja entrega)', '12% de comissão + 3,2% do pagamento online por pedido + R$ 110/mês acima de R$ 1.800 de venda', 'https://blog-parceiros.ifood.com.br/taxas-ifood/'],
    ['iFood (Plano Entrega, o iFood entrega)', '23% de comissão + 3,2% do pagamento online por pedido + R$ 150/mês acima de R$ 1.800', 'https://brendi.com.br/blog/planos-ifood-taxas-2026/'],
    ['Anota AI', 'R$ 99,99 a R$ 299,99/mês conforme o número de pedidos', 'https://anota.ai/blog/faq-anota-ai/'],
    ['Cardápio Web', 'R$ 169,99 (mesas) · R$ 209,99 (delivery) · R$ 269,99 (completo)/mês', 'https://ajuda.cardapioweb.com/boas-vindas/planos-funcionalidades-e-modulos-adicionais'],
    ['Goomer', 'grátis até 30 pedidos · R$ 99,90 + R$ 70 do delivery · R$ 184,90 · R$ 299,90/mês', 'https://goomer.com.br/planos'],
    ['Saipos', 'a partir de R$ 240,79/mês (gestão completa, fiscal, estoque)', 'https://saipos.com/sistema/delivery']
  ];
  var CHAVE_SENHA = 'pedesul_dev_senha', CHAVE_SESSAO = 'pedesul_dev_sessao';
  var st = { editando: null, lojas: [], anuncios: [], equipe: {}, anuncioEditando: null, aba: 'lojas' };

  // ---------------------------------------------------------------- de onde vêm os dados

  var fonte = COM_BANCO ? {
    lojas: function () { return api.rmdLojas(); },
    salvar: function (slug, c) { return api.rmdSalvarLoja(slug, c); },
    criar: function (d) { return api.rmdCriarLoja(d); },
    anuncios: function () { return api.rmdAnuncios(); },
    salvarAnuncio: function (x) { return api.rmdSalvarAnuncio(x); },
    apagarAnuncio: function (id) { return api.rmdApagarAnuncio(id); }
  } : {
    lojas: async function () { return P.listar(); },
    salvar: async function (slug, c) { return P.salvar(slug, c); },
    criar: async function (d) { return P.criar(d).slug; },
    anuncios: async function () { return P.anuncios(); },
    salvarAnuncio: async function (x) { return P.salvarAnuncio(x); },
    apagarAnuncio: async function (id) { return P.apagarAnuncio(id); }
  };

  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'aviso-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2800);
  }
  function lerL(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function gravarL(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } }
  function logadoDemo() { try { return sessionStorage.getItem(CHAVE_SESSAO) === '1'; } catch (e) { return false; } }
  function marcarLogado(sim) { try { if (sim) sessionStorage.setItem(CHAVE_SESSAO, '1'); else sessionStorage.removeItem(CHAVE_SESSAO); } catch (e) { /* idem */ } }
  async function hash(senha) {
    if (typeof crypto === 'undefined' || !crypto.subtle) throw new Error('Abra por http://localhost ou https para usar a senha.');
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pedesul-dev:' + senha));
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  // ---------------------------------------------------------------- entrada

  function telaLogin(msg) {
    $('#btn-sair').classList.add('oculto');
    var h = '<div class="login caixa"><h2>Área do desenvolvedor RMD</h2>' + (msg ? '<div class="erro-caixa">' + esc(msg) + '</div>' : '');
    if (COM_BANCO) {
      h += '<form id="form-login" data-tipo="banco"><div class="campo"><label for="l-usuario">Usuário ou e-mail do desenvolvedor</label><input id="l-usuario" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required maxlength="120"></div>' +
        '<div class="campo"><label for="l-senha">Senha</label><input id="l-senha" type="password" required autocomplete="current-password"></div>' +
        '<button class="btn btn-ouro btn-bloco" type="submit">Entrar</button></form>' +
        '<p style="text-align:center;margin:12px 0 0"><button class="btn btn-linha btn-peq" type="button" data-acao="esqueci-senha">Esqueci minha senha</button></p></div>';
    } else {
      var criar = !lerL(CHAVE_SENHA);
      h += '<div class="aviso-caixa">Modo demonstração: a senha e as lojas ficam só neste navegador.</div>' +
        '<form id="form-login" data-tipo="' + (criar ? 'criar' : 'entrar') + '">' +
        '<div class="campo"><label for="l-senha">' + (criar ? 'Crie a senha do desenvolvedor (mín. 6)' : 'Senha do desenvolvedor') + '</label><input id="l-senha" type="password" required minlength="6" autocomplete="' + (criar ? 'new-password' : 'current-password') + '"></div>' +
        (criar ? '<div class="campo"><label for="l-senha2">Repita a senha</label><input id="l-senha2" type="password" required minlength="6" autocomplete="new-password"></div>' : '') +
        '<button class="btn btn-ouro btn-bloco" type="submit">' + (criar ? 'Criar senha e entrar' : 'Entrar') + '</button></form></div>';
    }
    $('#conteudo').innerHTML = h;
    var f = $('#conteudo input'); if (f) f.focus();
  }

  // volta do link "Esqueci minha senha" (o código vem depois do # no endereço)
  function lerVoltaDoLink() {
    var h = new URLSearchParams(String(location.hash || '').replace(/^#/, ''));
    if (h.get('error_description')) return { erro: h.get('error_description') };
    if (h.get('type') === 'recovery' && h.get('access_token')) return { token: h.get('access_token') };
    return null;
  }
  function limparEndereco() { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; } }
  function telaNovaSenha(token, msg) {
    $('#btn-sair').classList.add('oculto');
    $('#conteudo').innerHTML = '<div class="login caixa"><h2>Criar senha nova</h2>' + (msg ? '<div class="erro-caixa">' + esc(msg) + '</div>' : '') +
      '<p style="font-size:14px;color:var(--texto-2)">Digite a senha nova da sua conta de desenvolvedor (pelo menos 6 caracteres). Ela vale também no administrador do RMD Ponto, que usa a mesma conta.</p>' +
      '<form id="form-nova-senha" data-token="' + esc(token) + '"><div class="campo"><label for="ns-1">Senha nova</label><input id="ns-1" type="password" required minlength="6" maxlength="72" autocomplete="new-password"></div>' +
      '<div class="campo"><label for="ns-2">Repita a senha nova</label><input id="ns-2" type="password" required minlength="6" maxlength="72" autocomplete="new-password"></div>' +
      '<button class="btn btn-ouro btn-bloco" type="submit">Salvar senha e entrar</button></form>' +
      (api.sessao() && !lerVoltaDoLink() ? '<p style="text-align:center;margin:12px 0 0"><button class="btn btn-linha btn-peq" type="button" data-acao="voltar-area">Voltar sem trocar</button></p>' : '') + '</div>';
    var f = $('#ns-1'); if (f) f.focus();
  }

  async function iniciar() {
    if (COM_BANCO) {
      var volta = lerVoltaDoLink();
      if (volta && volta.erro) { limparEndereco(); return telaLogin('O link de troca de senha não vale mais (expirou ou já foi usado). Toque em "Esqueci minha senha" de novo.'); }
      if (volta && volta.token) return telaNovaSenha(volta.token);
      if (!api.sessao()) return telaLogin();
      var sou = false;
      try { sou = await api.souRmd(); } catch (e) { if (e.codigo === 'REDE') return telaLogin(e.message); }
      if (!sou) { await api.sair(); return telaLogin('Esta conta não é de desenvolvedor da RMD.'); }
    } else if (!logadoDemo()) return telaLogin();
    $('#btn-sair').classList.remove('oculto');
    await recarregar();
  }

  async function recarregar() {
    try {
      st.lojas = await fonte.lojas(); st.anuncios = await fonte.anuncios(); st.erro = null;
      if (COM_BANCO && api.rmdPrazos) { try { var pz = await api.rmdPrazos(); st.lojas.forEach(function (l) { l.acesso_ate = pz[l.slug] || null; }); } catch (e) { /* sem prazos */ } }
    }
    catch (e) { st.erro = e.message; if (e.codigo === 'SEM_PERMISSAO') return telaLogin(e.message); }
    render();
  }

  // ---------------------------------------------------------------- telas

  function precoTexto(pl) { return pl.porPedido ? N.reais(pl.porPedido) + '/pedido (máx. ' + N.reais(pl.teto) + ')' : N.reais(pl.preco) + '/mês'; }
  function recursosBatem(pl, rec) { return Object.keys(pl.recursos).every(function (k) { return (rec[k] === undefined ? k !== 'parceiros' : rec[k] !== false) === pl.recursos[k]; }); }
  function planoDe(l) {
    var rec = l.recursos || {};
    var doCadastro = PLANOS.filter(function (pl) { return pl.id === l.plano; })[0];
    if (doCadastro && recursosBatem(doCadastro, rec)) return doCadastro.nome;
    var r = PLANOS.filter(function (pl) { return !pl.oculto && recursosBatem(pl, rec); })[0];
    return r ? r.nome : 'Personalizado';
  }
  // Cobrança do mês (só com o banco): pedidos e chamados de parceiro contados pelo banco, sem valores de venda.
  function htmlCobranca(l) {
    if (!COM_BANCO || l.pedidos_mes === undefined) return '';
    var real = l.modo === 'real', ped = real ? l.pedidos_mes : l.pedidos_mes_teste, cha = real ? l.chamadas_mes : l.chamadas_mes_teste;
    var v = window.RmdPlanos.valorDoMes(l.plano, ped, cha);
    if (v.gratis) return '<p style="font-size:13px;margin:8px 0 0">🎁 <b>Cortesia da RMD:</b> loja grátis, nada a cobrar · ' + ped + ' pedido(s) neste mês.</p>';
    return '<p style="font-size:13px;margin:8px 0 0">💲 <b>Este mês' + (real ? '' : ' (loja em teste: nada a cobrar)') + ':</b> ' + ped + ' pedido(s) · ' + cha + ' chamado(s) de entregador parceiro' +
      ' · plano ' + N.reais(v.plano) + (v.chamadas ? ' + chamados ' + N.reais(v.chamadas) : '') + ' = <b>' + N.reais(real ? v.total : 0) + '</b>' +
      (window.RmdPlanos.MES_GRATIS ? ' <span style="color:var(--texto-2)">(lembre: o 1º mês é grátis)</span>' : '') + '</p>';
  }
  // Enviar o acesso ao dono (pedido do Rinaldo, 22/11/2026): mensagem pronta com os links do sistema da loja.
  // Lojas com endereço próprio usam o endereço delas; as outras, o link de sistema próprio no Pede Sul. Sem senha na mensagem.
  var ENDERECO_PROPRIO = { etabrownie: 'https://rmd-etabrownie.github.io/', litoral: 'https://rmd-litoral.github.io/', 'conis-burger': 'https://rmd-conis.github.io/', aterrisse: 'https://rmd-aterrisse.github.io/' };
  // prazo do acesso (01/12/2026): 24 h a 7 dias, já vem 7 dias; "sem prazo" para cliente que já fechou
  var PRAZOS = [[24, '24 horas'], [48, '2 dias'], [72, '3 dias'], [120, '5 dias'], [168, '7 dias'], [0, 'Sem prazo (cliente fechado)']];
  function textoPrazo(horas) {
    if (!horas) return '';
    var ate = new Date(Date.now() + horas * 3600000), nome = PRAZOS.filter(function (p) { return p[0] === horas; })[0];
    return '\n\n⏳ Seu acesso de teste vale ' + (nome ? nome[1] : horas + ' horas') + ', até ' + ('0' + ate.getDate()).slice(-2) + '/' + ('0' + (ate.getMonth() + 1)).slice(-2) + ' às ' + ('0' + ate.getHours()).slice(-2) + ':' + ('0' + ate.getMinutes()).slice(-2) + '. Depois disso o sistema bloqueia sozinho; para continuar, é só me chamar.';
  }
  function mensagemAcesso(l, horas) {
    return mensagemAcessoBase(l) + textoPrazo(horas);
  }
  function mensagemAcessoBase(l) {
    var base = location.href.replace(/rmd\.html.*$/, '').replace(/[?#].*$/, ''), proprio = ENDERECO_PROPRIO[l.slug];
    var q = '?loja=' + encodeURIComponent(l.slug);
    var link = function (pag) { return proprio ? proprio + (pag === 'loja.html' ? '' : pag) : base + pag + q + (pag === 'loja.html' ? '&proprio=1' : ''); };
    return 'Olá! Aqui é o Rinaldo, da RMD. O sistema da ' + l.nome + ' está pronto' + (l.plano === 'cortesia' ? ', de cortesia (sem mensalidade)' : '') + ':\n\n' +
      '📱 Cardápio para os clientes (mande no Instagram e no WhatsApp):\n' + link('loja.html') + '\n\n' +
      '🖥️ Seu painel (pedidos, cardápio, preços, Pix, equipe e propagandas):\n' + link('painel.html') + '\nUsuário: dono\n\n' +
      '👩‍🍳 Cozinha: ' + link('cozinha.html') + '\n' +
      '🛵 Entregador: ' + link('entregador.html') + '\n' +
      'Os usuários da equipe (caixa, cozinha, entregador) estão no seu painel, em "Equipe".\n\n' +
      'A senha provisória eu te mando na próxima mensagem. No painel, em "Equipe", você troca as senhas e cria mais pessoas.\n' +
      'Para virar aplicativo no celular: abra o link no Chrome, toque nos 3 pontinhos e em "Instalar app" (ou "Adicionar à tela inicial").\n' +
      'Qualquer dúvida, me chame!';
  }
  // Rinaldo quer mandar pelo WhatsApp NORMAL, não pelo Business (22/11/2026).
  // Android: abre direto o app com.whatsapp (se não tiver, abre a página do WhatsApp). Computador: abre o WhatsApp Desktop (whatsapp://).
  function linkWhatsNormal(texto) {
    var t = encodeURIComponent(texto);
    if (/Android/i.test(navigator.userAgent)) {
      return 'intent://send?text=' + t + '#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=' + encodeURIComponent('https://wa.me/?text=' + t) + ';end';
    }
    if (/iPhone|iPad/i.test(navigator.userAgent)) return 'https://wa.me/?text=' + t;
    return 'whatsapp://send?text=' + t;
  }
  function linksDa(l) {
    var base = location.href.replace(/rmd\.html.*$/, '');
    var q = '?loja=' + encodeURIComponent(l.slug);
    return [['📱 Cardápio', 'loja.html'], ['🖥️ Painel', 'painel.html'], ['👨‍🍳 Cozinha', 'cozinha.html'], ['🛵 Entregador', 'entregador.html']].map(function (x) {
      return '<a class="btn btn-linha btn-peq" href="' + esc(base + x[1] + q) + '" target="_blank" rel="noopener">' + x[0] + '</a>';
    }).join('') +
      (COM_BANCO
        ? '<label style="display:inline-flex;align-items:center;gap:6px;font-size:13px">⏳ Prazo <select class="entrada" id="pz-' + esc(l.slug) + '" style="width:auto;padding:4px 8px">' +
            PRAZOS.map(function (p) { return '<option value="' + p[0] + '"' + (p[0] === 168 ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></label>' +
          '<button class="btn btn-ouro btn-peq" type="button" data-acao="enviar-acesso" data-slug="' + esc(l.slug) + '">📲 Enviar acesso ao dono</button>'
        : '<a class="btn btn-ouro btn-peq" href="' + esc(linkWhatsNormal(mensagemAcesso(l))) + '" rel="noopener">📲 Enviar acesso ao dono</a>') +
      '<button class="btn btn-linha btn-peq" type="button" data-acao="copiar-acesso" data-slug="' + esc(l.slug) + '">📋 Copiar mensagem</button>' +
      (function () { var pz = window.RmdMonitorVisual && window.RmdMonitorVisual.prazoLoja(l); return pz ? '<div style="width:100%;font-size:13px;font-weight:700;color:' + (pz.cor === 'ruim' ? 'var(--erro)' : 'var(--aviso)') + '">' + esc(pz.txt) + '</div>' : ''; })();
  }
  // aplica o prazo escolhido na loja (o servidor bloqueia sozinho quando vencer) e devolve as horas
  async function aplicarPrazo(slug) {
    var sel = $('#pz-' + slug), horas = sel ? Number(sel.value) : 0;
    if (COM_BANCO) await api.rmdPrazoAcesso(slug, horas);
    return horas;
  }

  function render() {
    var lojas = st.lojas;
    var naVitrine = lojas.filter(function (l) { return l.vitrine; }).length;
    var h = '<div class="aviso-caixa">Área técnica da plataforma: lojas, liberação, vitrine, recursos e propagandas. Vendas, pedidos e clientes são de cada loja e não aparecem aqui.</div>' +
      (COM_BANCO ? '<p style="text-align:right;margin:6px 0"><button class="btn btn-linha btn-peq" type="button" data-acao="trocar-senha">🔑 Trocar minha senha</button></p>' : '');
    if (st.erro) h += '<div class="erro-caixa" role="alert">' + esc(st.erro) + '</div>';
    h += '<div class="cartoes-resumo"><div class="cartao-num"><span>Lojas</span><strong>' + lojas.length + '</strong></div>' +
      '<div class="cartao-num"><span>Na vitrine Pede Sul</span><strong>' + naVitrine + '</strong></div>' +
      '<div class="cartao-num"><span>Sistema individual</span><strong>' + (lojas.length - naVitrine) + '</strong></div>' +
      '<div class="cartao-num"><span>Suspensas</span><strong style="color:' + (lojas.some(function (l) { return !l.liberada; }) ? 'var(--erro)' : 'var(--ok)') + '">' + lojas.filter(function (l) { return !l.liberada; }).length + '</strong></div></div>';
    h += '<div class="barra-acoes"><a class="btn btn-linha btn-peq" href="index.html" target="_blank" rel="noopener">🏖️ Abrir a vitrine</a><a class="btn btn-linha btn-peq" href="vendas.html" target="_blank" rel="noopener">💼 Página de vendas</a></div>';
    h += '<nav class="chips" aria-label="Partes da área do desenvolvedor">' + [['lojas', '🏪 Lojas'], ['monitor', '📡 Monitoramento'], ['parceiros', '🛵 Entregadores parceiros'], ['anuncios', '📣 Propagandas'], ['epocas', '🎉 Épocas'], ['erros', '🛠️ Erros do sistema'], ['planos', '💲 Planos e preços']].map(function (a) {
      return '<button type="button" class="chip' + (st.aba === a[0] ? ' agora' : '') + '" data-acao="aba" data-aba="' + a[0] + '" aria-pressed="' + (st.aba === a[0]) + '">' + a[1] + '</button>';
    }).join('') + '</nav>';
    if (st.aba === 'lojas') h += telaLojas(lojas);
    else if (st.aba === 'anuncios') h += telaAnuncios();
    else if (st.aba === 'epocas') h += telaEpocas();
    else if (st.aba === 'parceiros') h += telaParceiros();
    else if (st.aba === 'erros') h += telaErros();
    else if (st.aba === 'monitor') h += telaMonitor();
    else h += htmlPlanos() + '<div class="caixa"><h3 style="margin-top:0">Promoção de lançamento</h3><p style="font-size:14px;margin:0">Os ' + PROMO.vagas + ' primeiros levam o plano ' + esc(nomePlano(PROMO.plano)) + ' pelo preço do ' + esc(nomePlano(PROMO.pagaComo)) + ' (' + N.reais(PROMO.preco) + '/mês), e nos ' + PROMO.mesesMetade +
      ' primeiros meses ' + N.reais(PROMO.precoInicio) + '/mês. As inscrições da página de vendas vão para a lista da RMD no servidor e aparecem na área do desenvolvedor do Aterrisse.</p></div>';
    $('#conteudo').innerHTML = h;
  }

  function telaLojas(lojas) {
    var h = '<h2>Lojas</h2>' + lojas.map(function (l) {
      if (st.editando === l.slug) return formLoja(l);
      return '<div class="caixa dev-loja"><div class="dev-loja-cab"><span class="dev-logo" style="background:' + esc(l.cor || '#f2552c') + '">' + esc(l.icone || '🍽️') + '</span>' +
        '<div style="min-width:0;flex:1"><h3 style="margin:0">' + esc(l.nome) + '</h3><small style="color:var(--texto-2)">' + esc(l.segmento || '') + ' · código <b>' + esc(l.slug) + '</b></small><br>' +
        '<span class="status ' + (l.liberada ? 'st-PRONTO' : 'st-CANCELADO') + '">' + (l.liberada ? 'Liberada' : 'Suspensa') + '</span> ' +
        '<span class="status st-ACEITO">' + (l.vitrine ? 'Na vitrine Pede Sul' : 'Sistema individual') + '</span> ' +
        '<span class="status st-RECEBIDO">Plano ' + esc(planoDe(l)) + '</span>' +
        (COM_BANCO ? ' <span class="status ' + (l.tem_admin ? 'st-PRONTO' : 'st-CANCELADO') + '">' + (l.tem_admin ? 'Dono com acesso' : 'Sem acesso do dono') + '</span>' : '') + '</div>' +
        '<button class="btn btn-linha btn-peq" type="button" data-acao="editar" data-slug="' + esc(l.slug) + '">Editar</button></div>' +
        (l.liberada ? '' : (l.motivo ? '<p style="font-size:13px;color:var(--erro);margin:6px 0 0">Motivo: ' + esc(l.motivo) + '</p>' : '')) +
        htmlCobranca(l) + '<div class="barra-acoes" style="margin:10px 0 0">' + linksDa(l) + '</div>' + (COM_BANCO ? htmlAcessos(l) : '') + '</div>';
    }).join('');

    h += '<form id="form-nova" class="caixa"><h3 style="margin-top:0">+ Nova loja</h3><p style="font-size:13px;color:var(--texto-2);margin-top:0">A loja nasce liberada, com o cardápio vazio. ' +
      (COM_BANCO ? 'Depois crie o acesso do dono (usuário e senha) e passe para ele.' : 'O dono cadastra o cardápio no painel dela.') + '</p>' +
      '<div class="linha-2"><div class="campo"><label for="n-nome">Nome da loja *</label><input id="n-nome" required minlength="2" maxlength="80"></div>' +
      '<div class="campo"><label for="n-seg">Tipo de comida</label><input id="n-seg" maxlength="60" placeholder="Ex.: Açaí, Pizza, Marmita"></div></div>' +
      '<div class="linha-2"><div class="campo"><label for="n-icone">Ícone (emoji)</label><input id="n-icone" maxlength="8" value="🍽️"></div>' +
      '<div class="campo"><label for="n-cor">Cor</label><input id="n-cor" type="color" value="#f2552c"></div></div>' +
      '<div class="campo"><label for="n-plano">Plano</label><select id="n-plano">' + PLANOS.map(function (pl) { return '<option value="' + pl.id + '"' + (pl.destaque ? ' selected' : '') + '>' + esc(pl.nome) + ' · ' + precoTexto(pl) + '</option>'; }).join('') + '</select>' +
      '<span class="ajuda">Plano Salão: só a parte interna (balcão, cozinha, mesas); fica fora da vitrine.</span></div>' +
      '<div class="opcoes-radio"><label class="opcao"><input type="radio" name="n-modo" value="vitrine" checked> Aparece na vitrine do Pede Sul</label>' +
      '<label class="opcao"><input type="radio" name="n-modo" value="individual"> Sistema individual (marca e endereço próprios, fora da vitrine)</label></div>' +
      '<button class="btn btn-ouro" type="submit" style="margin-top:10px">Criar loja</button></form>';
    return h;
  }

  // Acessos da loja (só com o banco): a RMD vê quem tem acesso, cria o do dono e troca senha esquecida. Sem vendas.
  function htmlAcessos(l) {
    var eq = st.equipe[l.slug];
    var h = '<details class="dev-acessos" data-slug="' + esc(l.slug) + '"' + (eq ? ' open' : '') + '><summary>👤 Acessos da loja (' + (l.equipe || 0) + ')</summary>';
    if (!eq) return h + '<p style="font-size:13px">Carregando…</p></details>';
    h += eq.length ? '<ul style="padding-left:18px;font-size:14px">' + eq.map(function (m) {
      return '<li>' + esc(m.nome) + ' · <b>' + esc(m.usuario || '') + '</b> · ' + esc(m.papel) + (m.ativo ? '' : ' (desativado)') +
        ' <button class="btn btn-linha btn-peq" type="button" data-acao="senha-membro" data-slug="' + esc(l.slug) + '" data-id="' + esc(m.user_id) + '" data-nome="' + esc(m.nome) + '">Nova senha</button></li>';
    }).join('') + '</ul>' : '<p style="font-size:13px">Ninguém com acesso ainda.</p>';
    h += '<form class="form-acesso barra-acoes" data-slug="' + esc(l.slug) + '" style="flex-wrap:wrap">' +
      '<input class="entrada" name="nome" required minlength="2" maxlength="80" placeholder="Nome" aria-label="Nome">' +
      '<input class="entrada" name="usuario" required minlength="3" maxlength="30" placeholder="Usuário (ex.: dono)" aria-label="Usuário" autocapitalize="none" spellcheck="false">' +
      '<input class="entrada" name="senha" type="password" required minlength="4" maxlength="72" placeholder="Senha" aria-label="Senha" autocomplete="new-password" value="' + (l.modo === 'real' ? '' : SENHA_TESTE) + '">' +
      '<select name="papel" aria-label="Papel"><option value="admin">Dono (administrador)</option><option value="atendente">Atendente</option><option value="caixa">Caixa</option><option value="garcom">Garçom</option><option value="cozinha">Cozinha</option><option value="entregador">Entregador</option></select>' +
      '<button class="btn btn-ouro btn-peq" type="submit">Criar acesso</button></form></details>';
    return h;
  }

  function formLoja(l) {
    var rec = l.recursos || {};
    return '<form class="caixa dev-loja" id="form-loja" data-slug="' + esc(l.slug) + '"><h3 style="margin-top:0">Editar · ' + esc(l.nome) + ' <small style="color:var(--texto-2)">(' + esc(l.slug) + ')</small></h3>' +
      '<div class="linha-2"><div class="campo"><label for="e-nome">Nome</label><input id="e-nome" required minlength="2" maxlength="80" value="' + esc(l.nome) + '"></div>' +
      '<div class="campo"><label for="e-seg">Tipo de comida</label><input id="e-seg" maxlength="60" value="' + esc(l.segmento || '') + '"></div></div>' +
      '<div class="linha-2"><div class="campo"><label for="e-icone">Ícone</label><input id="e-icone" maxlength="8" value="' + esc(l.icone || '') + '"></div>' +
      '<div class="campo"><label for="e-cor">Cor</label><input id="e-cor" type="color" value="' + esc(/^#[0-9a-fA-F]{6}$/.test(l.cor || '') ? l.cor : '#f2552c') + '"></div></div>' +
      '<h4>Onde a loja aparece</h4><div class="opcoes-radio">' +
      '<label class="opcao"><input type="radio" name="e-modo" value="vitrine"' + (l.vitrine ? ' checked' : '') + '> Na vitrine do Pede Sul, junto com as outras lojas</label>' +
      '<label class="opcao"><input type="radio" name="e-modo" value="individual"' + (!l.vitrine ? ' checked' : '') + '> Sistema individual: só pelo link e QR Code da própria loja</label></div>' +
      '<h4>Liberação</h4><div class="opcoes-radio">' +
      '<label class="opcao"><input type="radio" name="e-lib" value="1"' + (l.liberada ? ' checked' : '') + '> Liberada (cardápio e pedidos funcionando)</label>' +
      '<label class="opcao"><input type="radio" name="e-lib" value="0"' + (!l.liberada ? ' checked' : '') + '> Suspensa (cardápio mostra “temporariamente indisponível” e sai da vitrine)</label></div>' +
      '<div class="campo" style="margin-top:8px"><label for="e-motivo">Motivo da suspensão (interno)</label><input id="e-motivo" maxlength="200" value="' + esc(l.motivo || '') + '"></div>' +
      (COM_BANCO ? '<h4>Pedidos</h4><div class="opcoes-radio"><label class="opcao"><input type="radio" name="e-pmodo" value="demo"' + (l.modo !== 'real' ? ' checked' : '') + '> Demonstração (pedidos chegam marcados TESTE)</label>' +
        '<label class="opcao"><input type="radio" name="e-pmodo" value="real"' + (l.modo === 'real' ? ' checked' : '') + '> Real (loja vendendo de verdade)</label></div>' : '') +
      '<h4>Recursos</h4><div class="barra-acoes" style="margin:0 0 6px">' + PLANOS.map(function (pl) {
        return '<button class="btn btn-linha btn-peq" type="button" data-acao="plano" data-plano="' + pl.id + '">Plano ' + esc(pl.nome) + '</button>';
      }).join('') + '</div><input type="hidden" id="e-plano" value="' + esc(l.plano || '') + '"><div style="display:flex;flex-wrap:wrap;gap:4px 16px">' + P.RECURSOS.map(function (r) {
        return '<label class="chk"><input type="checkbox" name="rec" value="' + r[0] + '"' + ((r[0] === 'parceiros' ? rec[r[0]] === true : rec[r[0]] !== false) ? ' checked' : '') + '> ' + esc(r[1]) + '</label>';
      }).join('') + '</div><p style="font-size:12px;color:var(--texto-2)">Recurso desligado some do painel e do cardápio da loja, e o sistema recusa se alguém tentar usar.</p>' +
      '<div class="barra-acoes"><button class="btn btn-ouro" type="submit">Salvar</button><button class="btn btn-linha" type="button" data-acao="cancelar">Cancelar</button></div></form>';
  }

  function nomePlano(id) { var pl = PLANOS.filter(function (x) { return x.id === id; })[0]; return pl ? pl.nome : id; }

  // ---------------------------------------------------------------- entregadores parceiros (motoboys cadastrados pela RMD, de fora das lojas)
  // Ficam na "loja" escondida rmd-parceiros: o acesso é criado igual ao de qualquer pessoa da equipe, com o papel Entregador.
  // As lojas do plano Entrega Total chamam um parceiro; o primeiro que aceitar leva a entrega. Cada chamado aceito: VALOR_CHAMADA para a RMD.
  function telaParceiros() {
    if (!COM_BANCO) return '<div class="aviso-caixa">Os entregadores parceiros funcionam só com o banco (site publicado ou banco de teste deste computador). No modo demonstração do aparelho não há contas.</div>';
    if (!st.parceiros) { carregarParceiros(); return '<p>Carregando…</p>'; }
    var entrada = location.href.replace(/rmd[.]html.*$/, '') + 'parceiro.html';
    var h = '<h2>Entregadores parceiros</h2><p style="font-size:14px;color:var(--texto-2)">Motoboys cadastrados pela RMD, de fora das lojas. As lojas do plano <b>Entrega Total</b> chamam um parceiro quando falta entregador; ' +
      'os parceiros que estão trabalhando veem o chamado e o primeiro que aceitar leva. O parceiro fica com a taxa de entrega; a loja paga ' + N.reais(window.RmdPlanos.VALOR_CHAMADA) + ' por chamado aceito para a RMD.</p>' +
      '<p style="font-size:14px">Entrada do parceiro no celular: <a href="' + esc(entrada) + '" target="_blank" rel="noopener">' + esc(entrada) + '</a></p>';
    h += st.parceiros.length ? st.parceiros.map(function (x) {
      return '<div class="caixa dev-loja"><div class="dev-loja-cab"><span class="dev-logo" style="background:#0e7c86">🛵</span><div style="flex:1;min-width:0"><h3 style="margin:0">' + esc(x.nome) + '</h3>' +
        '<small style="color:var(--texto-2)">usuário <b>' + esc(x.usuario || '—') + '</b>' + (x.telefone ? ' · ' + esc(x.telefone) : '') + ' · ' + x.corridas_mes + ' corrida(s) neste mês</small><br>' +
        '<span class="status ' + (x.ativo ? 'st-PRONTO' : 'st-CANCELADO') + '">' + (x.ativo ? 'Liberado' : 'Bloqueado') + '</span> ' +
        (x.ativo ? '<span class="status ' + (x.online ? 'st-ACEITO' : 'st-RECEBIDO') + '">' + (x.online ? 'Trabalhando agora' : 'Fora do trabalho') + '</span>' : '') + '</div>' +
        '<div class="barra-acoes" style="margin:0"><button class="btn btn-linha btn-peq" type="button" data-acao="parceiro-ativo" data-id="' + esc(x.id) + '" data-ativo="' + (x.ativo ? '0' : '1') + '" data-nome="' + esc(x.nome) + '">' + (x.ativo ? 'Bloquear' : 'Liberar') + '</button>' +
        '<button class="btn btn-linha btn-peq" type="button" data-acao="parceiro-telefone" data-id="' + esc(x.id) + '" data-tel="' + esc(x.telefone || '') + '">Telefone</button></div></div></div>';
    }).join('') : '<div class="vazio">Nenhum entregador parceiro ainda.</div>';
    h += '<form class="form-acesso caixa" data-slug="rmd-parceiros"><h3 style="margin-top:0">+ Novo entregador parceiro</h3>' +
      '<div class="barra-acoes" style="flex-wrap:wrap"><input class="entrada" name="nome" required minlength="2" maxlength="80" placeholder="Nome" aria-label="Nome">' +
      '<input class="entrada" name="usuario" required minlength="3" maxlength="30" placeholder="Usuário (ex.: zemoto)" aria-label="Usuário" autocapitalize="none" spellcheck="false">' +
      '<input class="entrada" name="senha" type="password" required minlength="4" maxlength="72" placeholder="Senha" aria-label="Senha" autocomplete="new-password" value="' + SENHA_TESTE + '">' +
      '<input type="hidden" name="papel" value="entregador"><button class="btn btn-ouro btn-peq" type="submit">Criar acesso</button></div>' +
      '<p style="font-size:12px;color:var(--texto-2);margin:6px 0 0">Antes de liberar, confira os documentos do motoboy (CNH, moto). Anote o telefone dele em "Telefone".</p></form>';
    return h;
  }
  async function carregarParceiros() {
    try { st.parceiros = await api.rmdParceiros(); } catch (e) { st.parceiros = []; alert(e.message); }
    if (st.aba === 'parceiros') render();
  }

  // ---------------------------------------------------------------- erros do sistema (manutenção: o que deu errado em cada loja, sem vendas nem clientes)
  // Cada página das lojas (cardápio, painel, cozinha, entregador) manda sozinha os erros para o banco (js/app.js); o banco tira e-mails e números longos.
  function telaErros() {
    if (!COM_BANCO) return '<div class="aviso-caixa">Os erros ficam guardados só no banco (site publicado). No modo demonstração não há servidor.</div>';
    if (!st.erros) { carregarErros(); return '<p>Carregando…</p>'; }
    var h = '<h2>Erros do sistema</h2><p style="font-size:14px;color:var(--texto-2)">Avisos que as páginas das lojas mandam sozinhas quando algo dá errado (tela travada, falha no servidor, função que não respondeu). ' +
      'Aqui não aparecem vendas, valores nem dados de clientes: e-mails e números longos (telefone, documento) são apagados antes de guardar. Corrija e marque como resolvido; se voltar a acontecer, ele reaparece.</p>' +
      '<div class="barra-acoes"><label class="chk"><input type="checkbox" data-acao="erros-todos"' + (st.errosTodos ? ' checked' : '') + '> Mostrar também os resolvidos</label>' +
      '<button class="btn btn-linha btn-peq" type="button" data-acao="erros-recarregar">Atualizar</button></div>';
    h += st.erros.length ? st.erros.map(function (x) {
      return '<div class="caixa dev-loja" style="border-left:5px solid ' + (x.resolvido ? 'var(--ok)' : 'var(--erro)') + '"><div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap">' +
        '<div style="flex:1;min-width:0">' + (window.RmdMonitorVisual ? (function (ex) { return '<div>📍 <b>' + esc(ex.onde) + '</b></div><div style="font-size:14px">' + esc(ex.oque) + '</div>'; })(window.RmdMonitorVisual.explicarErro(x)) : '') +
        '<b style="font-size:13px">' + esc(x.mensagem) + '</b><br><small style="color:var(--texto-2)">Loja <b>' + esc(x.loja || 'plataforma') + '</b> · página ' + esc(x.pagina) +
        ' · ' + x.vezes + ' vez(es) · última: ' + esc(N.dataHora(x.ultimo_em)) + ' · primeira: ' + esc(N.dataHora(x.primeiro_em)) + '</small>' +
        (x.detalhe ? '<pre style="white-space:pre-wrap;font-size:12px;margin:6px 0 0;color:var(--texto-2)">' + esc(x.detalhe) + '</pre>' : '') + '</div>' +
        '<div><button class="btn btn-linha btn-peq" type="button" data-acao="erro-resolvido" data-id="' + esc(x.id) + '" data-valor="' + (x.resolvido ? '0' : '1') + '">' + (x.resolvido ? 'Reabrir' : '✔ Resolvido') + '</button></div></div></div>';
    }).join('') : '<div class="vazio">Nenhum erro aberto. Tudo funcionando.</div>';
    return h;
  }
  async function carregarErros() {
    try { st.erros = await api.rmdErros(!!st.errosTodos); } catch (e) { st.erros = []; alert(e.message); }
    if (st.aba === 'erros') render();
  }

  // ---------------------------------------------------------------- monitoramento (pedido do Rinaldo, 30/11/2026)
  // Se cada empresa está funcionando, se o sistema está no ar e se está tendo acesso.
  // Coletivo = loja na vitrine do Pede Sul; individual = sistema próprio da loja (endereço dela ou link próprio).
  // Os números vêm do banco (só contagens de páginas abertas, sem dados das pessoas; pedidos só a quantidade).
  // "No ar" dos sites é conferido por este aparelho na hora (abre o endereço e vê se respondeu).
  function haQuanto(iso) {
    if (!iso) return 'nunca';
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'agora';
    if (m < 60) return 'há ' + m + ' min';
    var hr = Math.round(m / 60);
    if (hr < 24) return 'há ' + hr + ' h';
    var d = Math.round(hr / 24);
    return 'há ' + d + (d === 1 ? ' dia' : ' dias');
  }
  function maisRecente(lista) { return lista.filter(Boolean).sort().pop() || null; }
  function horasDesde(iso) { return iso ? (Date.now() - new Date(iso).getTime()) / 3600000 : Infinity; }
  function siteSituacao(url) {
    var s = st.sites && st.sites[url];
    return s === 'ok' ? '<b style="color:var(--ok)">no ar</b>' : s === 'fora' ? '<b style="color:var(--erro)">FORA DO AR</b>' : 'conferindo…';
  }
  async function conferirSites() {
    var urls = ['https://rmd-pedesul.github.io/'].concat(Object.keys(ENDERECO_PROPRIO).map(function (k) { return ENDERECO_PROPRIO[k]; }));
    st.sites = st.sites || {};
    await Promise.all(urls.map(async function (u) {
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var t = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
      try { await fetch(u + '?monitor=' + Date.now(), { mode: 'no-cors', cache: 'no-store', signal: ctl ? ctl.signal : undefined }); st.sites[u] = 'ok'; }
      catch (e) { st.sites[u] = 'fora'; }
      clearTimeout(t);
    }));
    if (st.aba === 'monitor') render();
  }
  async function carregarMonitor() {
    st.monitorCarregando = true;
    try {
      st.monitor = await api.rmdMonitor(); st.monitorErro = null;
      // a lista dos erros em aberto, explicada (01/12/2026: "só diz 2 erros, mas não diz o que é")
      try { st.monitor.erros = await api.rmdErros(false); } catch (x) { st.monitor.erros = null; }
      try { var pzm = await api.rmdPrazos(); (st.monitor.lojas || []).forEach(function (l) { l.acesso_ate = pzm[l.slug] || null; }); } catch (x) { /* sem prazos */ }
    }
    catch (e) { st.monitorErro = e.message || 'Sem resposta do banco.'; if (!st.monitor) st.monitor = { falhou: true }; }
    st.monitorCarregando = false;
    st.monitorEm = new Date();
    if (st.aba === 'monitor') render();
    conferirSites();
  }
  function telaMonitor() {
    if (!COM_BANCO) return '<div class="aviso-caixa">O monitoramento usa o banco (site publicado). No modo demonstração não há servidor.</div>';
    if (!st.monitor) { if (!st.monitorCarregando) carregarMonitor(); return '<p>Carregando…</p>'; }
    var m = st.monitor, lojas = m.lojas || [], V = window.RmdMonitorVisual;
    var func = lojas.filter(function (l) { return V.situacao(l).cor === 'bom'; }).length;
    var comErro = lojas.filter(function (l) { return l.erros_abertos > 0; }).length;
    var semUso = lojas.filter(function (l) { var a = V.avaliacaoTeste(l, m.inicio_horas); return a && a.bloquear; }).length;
    var h = '<h2>Monitoramento</h2><p style="font-size:14px;color:var(--texto-2)">Para cada empresa: quantas pessoas abriram o cardápio, em que horários, os pedidos e se a equipe da loja está usando o sistema ' +
      '(importante no teste grátis: se não usa, dá para bloquear aqui). Também mostra se os sites estão no ar. Atualiza sozinho a cada 1 minuto.</p>';
    if (st.monitorErro) h += '<div class="erro-caixa" role="alert">🔴 O banco não respondeu: ' + esc(st.monitorErro) + '</div>';
    h += '<div class="cartoes-resumo">' +
      '<div class="cartao-num"><span>Banco (servidor)</span><strong style="color:' + (st.monitorErro ? 'var(--erro)' : 'var(--ok)') + '">' + (st.monitorErro ? 'Fora' : 'No ar') + '</strong></div>' +
      '<div class="cartao-num"><span>Site Pede Sul</span><strong style="font-size:18px">' + siteSituacao('https://rmd-pedesul.github.io/') + '</strong></div>' +
      '<div class="cartao-num"><span>Empresas funcionando hoje</span><strong>' + func + ' de ' + lojas.length + '</strong></div>' +
      '<div class="cartao-num"><span>Teste grátis sem uso</span><strong style="color:' + (semUso ? 'var(--erro)' : 'var(--ok)') + '">' + semUso + '</strong></div>' +
      '<div class="cartao-num"><span>Com erro aberto</span><strong style="color:' + (comErro ? 'var(--erro)' : 'var(--ok)') + '">' + comErro + '</strong></div></div>';
    h += '<h3 style="margin:16px 0 8px">📊 Relatório de acessos</h3>' + V.relatorio(m) + V.errosHtml(m, { botoes: true }) + '<h3 style="margin:16px 0 8px">Detalhes de cada empresa</h3>';
    h += V.vitrine(m.vitrine);
    if (m.erros_plataforma && !m.erros) h += '<p style="color:var(--erro);font-size:14px">' + m.erros_plataforma + ' erro(s) da plataforma em aberto (veja em "Erros do sistema")</p>';
    h += V.ordenar(lojas, m.inicio_horas).map(function (l) {
      var prop = ENDERECO_PROPRIO[l.slug];
      return V.cartao(l, { inicioHoras: m.inicio_horas, endereco: prop, siteSituacao: prop ? siteSituacao(prop) : '', botoes: true, erros: m.erros });
    }).join('');
    h += '<p style="font-size:12px;color:var(--texto-2)">' + esc(V.nota(m.inicio_horas)) + '</p>';
    h += '<div class="barra-acoes"><button class="btn btn-linha btn-peq" type="button" data-acao="monitor-recarregar">Atualizar agora</button>' +
      '<small style="color:var(--texto-2)">Conferido às ' + (st.monitorEm ? ('0' + st.monitorEm.getHours()).slice(-2) + ':' + ('0' + st.monitorEm.getMinutes()).slice(-2) : '--') + '</small></div>';
    return h;
  }
  setInterval(function () {
    if (st.aba === 'monitor' && !st.monitorCarregando && (typeof document.hidden === 'undefined' || !document.hidden)) carregarMonitor();
  }, 60000);

  // ---------------------------------------------------------------- épocas (tema da vitrine que liga sozinho perto de cada festa)
  function dataCurta(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function telaEpocas() {
    var T = window.PedeSulTemas;
    if (!T) return '<div class="vazio">Calendário das épocas indisponível.</div>';
    var agora = T.temaDoDia(new Date()), base = location.href.replace(/rmd\.html.*$/, '');
    var h = '<h2>Épocas do ano</h2><p style="font-size:14px;color:var(--texto-2)">Perto de cada festa a vitrine muda sozinha: cores, enfeites com movimento e uma propaganda de saudação no começo da faixa. ' +
      'Não precisa ligar nada. Carnaval e Páscoa mudam de data todo ano e são calculados sozinhos.</p>';
    h += '<div class="caixa"><b>Agora:</b> ' + (agora ? esc(agora.emoji + ' ' + agora.nome) + ' (até ' + dataCurta(agora.fim) + ')' : 'sem tema (vitrine com as cores normais do Pede Sul)') + '</div>';
    h += T.proximos(new Date(), 12).map(function (t) {
      return '<div class="caixa dev-loja"><div class="dev-loja-cab"><span class="dev-logo" style="background:linear-gradient(135deg,' + esc(t.cores[0]) + ',' + esc(t.cores[1]) + ')">' + esc(t.emoji) + '</span>' +
        '<div style="flex:1;min-width:0"><h3 style="margin:0">' + esc(t.nome) + '</h3><small style="color:var(--texto-2)">' + dataCurta(t.inicio) + ' a ' + dataCurta(t.fim) + '</small><br>' +
        '<span class="status ' + (t.ativo ? 'st-PRONTO' : 'st-RECEBIDO') + '">' + (t.ativo ? 'No ar agora' : 'Liga sozinho em ' + dataCurta(t.inicio)) + '</span></div>' +
        '<a class="btn btn-linha btn-peq" href="' + esc(base + 'index.html?tema=' + t.id) + '" target="_blank" rel="noopener">Ver como fica</a></div></div>';
    }).join('');
    return h;
  }

  // ---------------------------------------------------------------- propagandas (faixa que passa no topo da vitrine)

  var TIPOS = { destaque: 'Destaque da plataforma', loja: 'Loja do Pede Sul', promocao: 'Promoção de uma loja', patrocinador: 'Patrocinador (empresa de fora)' };
  function telaAnuncios() {
    var hoje = new Date().toISOString().slice(0, 10);
    var h = '<h2>Propagandas da vitrine</h2><p style="font-size:14px;color:var(--texto-2)">Passam sozinhas no topo da vitrine, uma a cada 5 segundos, na ordem abaixo. Patrocinador aparece com a marca “Patrocinado”.</p>';
    h += st.anuncios.length ? st.anuncios.map(function (a) {
      var noAr = a.ativo !== false && (!a.inicio || a.inicio <= hoje) && (!a.fim || a.fim >= hoje);
      if (st.anuncioEditando === a.id) return formAnuncio(a);
      return '<div class="caixa dev-loja"><div class="dev-loja-cab"><span class="dev-logo" style="background:' + esc(a.cor || '#f2552c') + '">📣</span><div style="flex:1;min-width:0"><h3 style="margin:0">' + esc(a.titulo) + '</h3>' +
        '<small style="color:var(--texto-2)">' + esc(TIPOS[a.tipo] || a.tipo) + (a.loja ? ' · loja ' + esc(a.loja) : '') + (a.anunciante ? ' · ' + esc(a.anunciante) : '') + ' · ordem ' + esc(a.ordem || 0) +
        (a.inicio || a.fim ? ' · ' + esc((a.inicio || '…') + ' até ' + (a.fim || '…')) : '') + '</small><br><span class="status ' + (noAr ? 'st-PRONTO' : 'st-CANCELADO') + '">' + (noAr ? 'No ar' : 'Fora do ar') + '</span></div>' +
        '<button class="btn btn-linha btn-peq" type="button" data-acao="editar-anuncio" data-id="' + esc(a.id) + '">Editar</button></div></div>';
    }).join('') : '<div class="vazio">Nenhuma propaganda.</div>';
    h += st.anuncioEditando === 'novo' ? formAnuncio({ tipo: 'promocao', ativo: true, ordem: st.anuncios.length + 1 }) :
      '<button class="btn btn-ouro" type="button" data-acao="editar-anuncio" data-id="novo">+ Nova propaganda</button>';
    return h;
  }
  function formAnuncio(a) {
    return '<form class="caixa" id="form-anuncio" data-id="' + esc(a.id || '') + '"><h3 style="margin-top:0">' + (a.id ? 'Editar propaganda' : 'Nova propaganda') + '</h3>' +
      '<div class="linha-2"><div class="campo"><label for="a-tipo">Tipo</label><select id="a-tipo">' + Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '"' + (a.tipo === k ? ' selected' : '') + '>' + esc(TIPOS[k]) + '</option>'; }).join('') + '</select></div>' +
      '<div class="campo"><label for="a-loja">Loja (o toque abre a loja)</label><select id="a-loja"><option value="">— nenhuma —</option>' + st.lojas.map(function (l) { return '<option value="' + esc(l.slug) + '"' + (a.loja === l.slug ? ' selected' : '') + '>' + esc(l.nome) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="campo"><label for="a-titulo">Título *</label><input id="a-titulo" required minlength="2" maxlength="60" value="' + esc(a.titulo || '') + '"></div>' +
      '<div class="campo"><label for="a-texto">Texto</label><input id="a-texto" maxlength="140" value="' + esc(a.texto || '') + '"></div>' +
      '<div class="linha-2"><div class="campo"><label for="a-anunciante">Patrocinador (nome)</label><input id="a-anunciante" maxlength="80" value="' + esc(a.anunciante || '') + '"></div>' +
      '<div class="campo"><label for="a-link">Link do patrocinador (https://…)</label><input id="a-link" type="url" maxlength="300" value="' + esc(a.link || '') + '"></div></div>' +
      '<div class="linha-2"><div class="campo"><label for="a-cor">Cor de fundo</label><input id="a-cor" type="color" value="' + esc(/^#[0-9a-fA-F]{6}$/.test(a.cor || '') ? a.cor : '#f2552c') + '"></div>' +
      '<div class="campo"><label for="a-img">Imagem (opcional)</label><input id="a-img" type="file" accept="image/png,image/jpeg,image/webp"><span class="ajuda">' + (a.imagem_url ? 'Já tem imagem. Envie outra para trocar.' : 'Fica atrás do texto, escurecida.') + '</span>' +
      (a.imagem_url ? '<label class="chk"><input type="checkbox" id="a-sem-img"> Tirar a imagem</label>' : '') + '</div></div>' +
      '<div class="linha-2"><div class="campo"><label for="a-inicio">Começa em</label><input id="a-inicio" type="date" value="' + esc(a.inicio || '') + '"></div>' +
      '<div class="campo"><label for="a-fim">Termina em</label><input id="a-fim" type="date" value="' + esc(a.fim || '') + '"></div></div>' +
      '<div class="linha-2"><div class="campo"><label for="a-ordem">Ordem</label><input id="a-ordem" type="number" min="0" max="99" value="' + esc(a.ordem || 0) + '"></div>' +
      '<div class="campo"><label class="chk" style="margin-top:28px"><input type="checkbox" id="a-ativo"' + (a.ativo !== false ? ' checked' : '') + '> No ar</label></div></div>' +
      '<div class="barra-acoes"><button class="btn btn-ouro" type="submit">Salvar</button><button class="btn btn-linha" type="button" data-acao="cancelar-anuncio">Cancelar</button>' +
      (a.id ? '<button class="btn btn-linha" type="button" data-acao="apagar-anuncio" data-id="' + esc(a.id) + '" style="margin-left:auto;color:var(--erro)">Apagar</button>' : '') + '</div></form>';
  }
  // Reduz a imagem enviada (largura máx. 1200 px, JPEG) para caber no banco.
  function lerImagem(arq) {
    return new Promise(function (ok, falha) {
      if (!arq) return ok(null);
      if (!/^image\/(png|jpeg|webp)$/.test(arq.type)) return falha(new Error('Use imagem PNG, JPG ou WEBP.'));
      var r = new FileReader();
      r.onerror = function () { falha(new Error('Não foi possível ler a imagem.')); };
      r.onload = function () {
        var img = new Image();
        img.onerror = function () { falha(new Error('Imagem inválida.')); };
        img.onload = function () {
          var w = Math.min(1200, img.width), h = Math.round(img.height * w / img.width);
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          var q = 0.82, url = c.toDataURL('image/jpeg', q);
          while (url.length > 550000 && q > 0.4) { q -= 0.1; url = c.toDataURL('image/jpeg', q); }
          if (url.length > 590000) return falha(new Error('Imagem grande demais. Use uma menor.'));
          ok(url);
        };
        img.src = r.result;
      };
      r.readAsDataURL(arq);
    });
  }

  function htmlPlanos() {
    var h = '<div class="caixa"><h3 style="margin-top:0">Planos para oferecer</h3><p style="font-size:13px;color:var(--texto-2)">Sugestão da RMD com base nos preços do mercado (o iFood é só a referência; as taxas não foram copiadas). Os valores são seus para decidir. Nenhum plano cobra porcentagem sobre as vendas.' +
      (window.RmdPlanos.MES_GRATIS ? ' Primeiro mês grátis em todos.' : '') + ' Chamado de entregador parceiro: ' + N.reais(window.RmdPlanos.VALOR_CHAMADA) + ' cada (o motoboy fica com a taxa de entrega).</p><div class="grade">';
    PLANOS.forEach(function (pl) {
      h += '<div class="resumo-bloco" style="margin:0;' + (pl.destaque ? 'border-color:var(--ouro)' : '') + '">' + (pl.destaque ? '<span class="selo-agora">MAIS INDICADO</span>' : '') +
        '<h3 style="margin:6px 0 2px;font-size:20px;color:var(--creme)">' + esc(pl.nome) + '</h3><div style="font-size:13px;color:var(--texto-2)">' + esc(pl.para) + '</div>' +
        '<div class="preco" style="margin:8px 0 2px">' + (pl.porPedido ? N.reais(pl.porPedido) + '<small style="font-size:13px;color:var(--texto-2)"> /pedido · máx. ' + N.reais(pl.teto) + '/mês</small>' : N.reais(pl.preco) + '<small style="font-size:13px;color:var(--texto-2)"> /mês</small>') + '</div>' +
        '<ul style="padding-left:18px;margin:8px 0;font-size:14px">' + pl.itens.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></div>';
    });
    return h + '</div><p style="font-size:13px;margin:12px 0 4px"><b>Implantação (opcional, uma vez):</b> ' + N.reais(window.RmdPlanos.IMPLANTACAO) + '.</p>' +
      '<details style="margin-top:8px" open><summary>Comparação com o mercado (pesquisa de 27/10/2026; iFood conferido nos prints de 22/11/2026)</summary><ul style="padding-left:18px;font-size:13px">' +
      MERCADO.map(function (m) { return '<li><b>' + esc(m[0]) + ':</b> ' + esc(m[1]) + ' (<a href="' + esc(m[2]) + '" target="_blank" rel="noopener">fonte</a>)</li>'; }).join('') + '</ul></details></div>';
  }

  // ---------------------------------------------------------------- ações

  async function abrirAcessos(slug) {
    if (!COM_BANCO || st.equipe[slug]) return;
    try { st.equipe[slug] = await api.rmdEquipe(slug); } catch (e) { alert(e.message); return; }
    render();
  }

  document.addEventListener('toggle', function (ev) {
    var d = ev.target;
    if (d.classList && d.classList.contains('dev-acessos') && d.open) abrirAcessos(d.dataset.slug);
  }, true);

  document.addEventListener('click', async function (ev) {
    var el = ev.target.closest('[data-acao]');
    if (!el) return;
    var a = el.dataset.acao;
    if (a === 'sair') { if (COM_BANCO) await api.sair(); else marcarLogado(false); telaLogin(); }
    else if (a === 'enviar-acesso' || a === 'copiar-acesso') {
      var lj = st.lojas.filter(function (x) { return x.slug === el.dataset.slug; })[0];
      if (!lj) return;
      var horas;
      el.disabled = true;
      try { horas = await aplicarPrazo(lj.slug); } catch (e) { el.disabled = false; alert('Não deu para marcar o prazo: ' + e.message); return; }
      el.disabled = false;
      var txt = mensagemAcesso(lj, horas);
      if (a === 'enviar-acesso') location.href = linkWhatsNormal(txt);
      else {
        try { await navigator.clipboard.writeText(txt); toast('Mensagem copiada. Cole no WhatsApp da pessoa.'); }
        catch (e) { prompt('Copie a mensagem:', txt); }
      }
      if (COM_BANCO) setTimeout(recarregar, 1500); // mostra o prazo novo no cartão da loja
    }
    else if (a === 'trocar-senha') {
      var tkn = await api._token();
      if (!tkn) return telaLogin('Sua entrada venceu. Entre de novo ou use "Esqueci minha senha".');
      telaNovaSenha(tkn);
    }
    else if (a === 'voltar-area') { iniciar(); }
    else if (a === 'esqueci-senha') {
      var em = ($('#l-usuario') && $('#l-usuario').value.trim()) || '';
      if (em.indexOf('@') < 0) em = (prompt('Qual é o e-mail da sua conta de desenvolvedor?') || '').trim();
      if (em.indexOf('@') < 0) return;
      el.disabled = true;
      try {
        await api.recuperarSenha(em, location.origin + location.pathname);
        telaLogin();
        $('#conteudo .login').insertAdjacentHTML('afterbegin', '<div class="aviso-caixa" role="status">Pronto! Se <b>' + esc(em) + '</b> for de desenvolvedor, chega um e-mail em alguns minutos com o link para criar a senha nova. ' +
          'Olhe também a caixa de lixo eletrônico (spam). Abra o link neste mesmo aparelho.</div>');
      } catch (e) { el.disabled = false; alert(/rate|seconds|too many/i.test(e.message) ? 'Espere 1 minuto antes de pedir outro e-mail.' : e.message); }
    }
    else if (a === 'aba') { st.aba = el.dataset.aba; if (st.aba === 'parceiros') st.parceiros = null; if (st.aba === 'erros') st.erros = null; if (st.aba === 'monitor') st.monitor = null; render(); }
    else if (a === 'monitor-recarregar') { st.monitor = null; render(); }
    else if (a === 'mon-erro-ok') {
      if (!confirm('Este erro já foi corrigido? Ele sai da lista. Se acontecer de novo, volta sozinho.')) return;
      el.disabled = true;
      try { await api.rmdErroResolvido(Number(el.dataset.id), true); } catch (e) { alert(e.message); el.disabled = false; return; }
      st.erros = null; carregarMonitor();
    }
    else if (a === 'mon-bloquear' || a === 'mon-desbloquear') {
      var bloq = a === 'mon-bloquear', nomeL = el.dataset.nome;
      var motivo = bloq ? prompt('Bloquear ' + nomeL + '? O cardápio, o painel e as outras telas param de funcionar até você desbloquear. Motivo (aparece para a loja):', 'Teste grátis encerrado: o sistema não foi usado.') : null;
      if (bloq && motivo === null) return;
      if (!bloq && !confirm('Desbloquear ' + nomeL + '? As telas voltam a funcionar.')) return;
      el.disabled = true;
      try { await api.rmdSalvarLoja(el.dataset.slug, bloq ? { liberada: false, motivo: motivo } : { liberada: true, motivo: '' }); toast(bloq ? nomeL + ' bloqueada.' : nomeL + ' desbloqueada.'); }
      catch (e) { alert(e.message); el.disabled = false; return; }
      await recarregar(); st.monitor = null; render();
    }
    else if (a === 'erros-todos') { st.errosTodos = el.checked; st.erros = null; render(); }
    else if (a === 'erros-recarregar') { st.erros = null; render(); }
    else if (a === 'erro-resolvido') { try { await api.rmdErroResolvido(Number(el.dataset.id), el.dataset.valor === '1'); } catch (e) { alert(e.message); } st.erros = null; render(); }
    else if (a === 'editar') { st.editando = el.dataset.slug; render(); var f = $('#form-loja'); if (f) f.scrollIntoView({ block: 'start' }); }
    else if (a === 'cancelar') { st.editando = null; render(); }
    else if (a === 'plano') {
      var pl = PLANOS.filter(function (x) { return x.id === el.dataset.plano; })[0];
      document.querySelectorAll('#form-loja input[name="rec"]').forEach(function (cx) { if (pl.recursos[cx.value] !== undefined) cx.checked = pl.recursos[cx.value]; });
      $('#e-plano').value = pl.id;
      if (pl.interno) { var ind = document.querySelector('#form-loja input[name="e-modo"][value="individual"]'); if (ind) ind.checked = true; }
      toast('Recursos do plano ' + pl.nome + ' marcados. Confira e toque em Salvar.');
    }
    else if (a === 'senha-membro') {
      var nova = prompt('Nova senha para ' + el.dataset.nome + ' (provisória; deixe em branco para usar a senha inicial padrão):', '');
      if (nova === null) return;
      if (nova === '') nova = SENHA_TESTE;
      try { await api.trocarSenha(el.dataset.id, nova, el.dataset.slug); toast('Senha trocada. Passe a senha nova para a pessoa.'); } catch (e) { alert(e.message); }
    }
    else if (a === 'parceiro-ativo') {
      var ativar = el.dataset.ativo === '1';
      if (!ativar && !confirm('Bloquear ' + el.dataset.nome + '? Ele para de ver os chamados na hora.')) return;
      try { await api.rmdSalvarParceiro({ id: el.dataset.id, ativo: ativar }); toast(ativar ? 'Parceiro liberado.' : 'Parceiro bloqueado.'); st.parceiros = null; carregarParceiros(); } catch (e) { alert(e.message); }
    }
    else if (a === 'parceiro-telefone') {
      var tel = prompt('Telefone do parceiro com DDD (só números):', el.dataset.tel || '');
      if (tel === null) return;
      try { await api.rmdSalvarParceiro({ id: el.dataset.id, telefone: tel }); toast('Telefone salvo.'); st.parceiros = null; carregarParceiros(); } catch (e) { alert(e.message); }
    }
    else if (a === 'editar-anuncio') { st.anuncioEditando = el.dataset.id; render(); var fa = $('#form-anuncio'); if (fa) fa.scrollIntoView({ block: 'start' }); }
    else if (a === 'cancelar-anuncio') { st.anuncioEditando = null; render(); }
    else if (a === 'apagar-anuncio') {
      if (!confirm('Apagar esta propaganda?')) return;
      try { await fonte.apagarAnuncio(el.dataset.id); st.anuncioEditando = null; toast('Propaganda apagada.'); await recarregar(); } catch (e) { alert(e.message); }
    }
  });

  document.addEventListener('submit', async function (ev) {
    var f = ev.target;
    ev.preventDefault();
    if (f.id === 'form-nova-senha') {
      var s1 = $('#ns-1').value, s2 = $('#ns-2').value, tk = f.dataset.token;
      if (s1.length < 6) return telaNovaSenha(tk, 'A senha precisa ter pelo menos 6 caracteres.');
      if (s1 !== s2) return telaNovaSenha(tk, 'As duas senhas não são iguais.');
      try {
        var u = await api.novaSenhaComCodigo(tk, s1);
        limparEndereco();
        await api.entrar(u.email, s1);
        toast('Senha nova salva. Bem-vindo!');
        return iniciar();
      } catch (e) { if (e.codigo === 'AUTH' && /expirou|já foi usado/.test(e.message)) { limparEndereco(); return telaLogin(e.message); } return telaNovaSenha(tk, e.message); }
    }
    if (f.id === 'form-login') {
      try {
        if (f.dataset.tipo === 'banco') { await api.entrar($('#l-usuario').value.trim(), $('#l-senha').value); return iniciar(); }
        var senha = $('#l-senha').value;
        if (f.dataset.tipo === 'criar') {
          if (senha.length < 6) return telaLogin('A senha precisa ter pelo menos 6 caracteres.');
          if (senha !== $('#l-senha2').value) return telaLogin('As senhas não são iguais.');
          gravarL(CHAVE_SENHA, await hash(senha));
        } else if ((await hash(senha)) !== lerL(CHAVE_SENHA)) return telaLogin('Senha incorreta.');
        marcarLogado(true); iniciar();
      } catch (e) { telaLogin(e.message); }
    } else if (f.id === 'form-nova') {
      try {
        var plano = PLANOS.filter(function (x) { return x.id === $('#n-plano').value; })[0];
        var nome = $('#n-nome').value.trim();
        var slug = await fonte.criar({ nome: nome, slug: P.slugDe(nome), segmento: $('#n-seg').value, icone: $('#n-icone').value.trim() || '🍽️', cor: $('#n-cor').value,
          vitrine: !plano.interno && f.querySelector('input[name="n-modo"]:checked').value === 'vitrine', plano: plano.id, recursos: Object.assign(P.todosLigados(), plano.recursos) });
        toast('Loja ' + nome + ' criada (código ' + slug + ').');
        await recarregar();
      } catch (e) { alert(e.message); }
    } else if (f.id === 'form-loja') {
      var slugL = f.dataset.slug, antes = st.lojas.filter(function (x) { return x.slug === slugL; })[0];
      var rec = {};
      P.RECURSOS.forEach(function (r) { rec[r[0]] = !!f.querySelector('input[name="rec"][value="' + r[0] + '"]').checked; });
      if (!rec.entrega && !rec.retirada && !rec.local) { alert('Deixe pelo menos uma forma de receber pedido (entrega, retirada ou consumo na loja).'); return; }
      var lib = f.querySelector('input[name="e-lib"]:checked').value === '1';
      if (antes.liberada && !lib && !confirm('Suspender ' + antes.nome + '? O cardápio fica indisponível para os clientes.')) return;
      var bate = function (pl) { return pl && Object.keys(pl.recursos).every(function (k) { return rec[k] === pl.recursos[k]; }); };
      var escolhido = PLANOS.filter(function (pl) { return pl.id === $('#e-plano').value; })[0];
      var achado = bate(escolhido) ? escolhido : PLANOS.filter(bate)[0];
      var campos = { nome: $('#e-nome').value.trim(), segmento: $('#e-seg').value.trim(), icone: $('#e-icone').value.trim() || '🍽️', cor: $('#e-cor').value,
        vitrine: f.querySelector('input[name="e-modo"]:checked').value === 'vitrine', liberada: lib, motivo: $('#e-motivo').value.trim(), recursos: rec,
        plano: achado ? achado.id : 'personalizado' };
      var pm = f.querySelector('input[name="e-pmodo"]:checked');
      if (pm) {
        if (pm.value === 'real' && antes.modo !== 'real' && !confirm('Passar ' + antes.nome + ' para vendas REAIS? Os pedidos deixam de ser marcados como TESTE.')) return;
        campos.modo = pm.value;
      }
      try { await fonte.salvar(slugL, campos); st.editando = null; toast('Loja salva.'); await recarregar(); } catch (e) { alert(e.message); }
    } else if (f.classList.contains('form-acesso')) {
      var d = { loja: f.dataset.slug, nome: f.elements.nome.value.trim(), usuario: N.normalizarUsuario(f.elements.usuario.value), senha: f.elements.senha.value, papel: f.elements.papel.value };
      if (!/^[a-z0-9._-]{3,30}$/.test(d.usuario)) { alert('Usuário com 3 a 30 letras ou números, sem acento e sem espaço.'); return; }
      if (d.senha.length < 4) { alert('A senha precisa ter pelo menos 4 caracteres. Com a loja vendendo de verdade, a pessoa cria a definitiva no primeiro acesso.'); return; }
      try {
        await api.criarAcesso(d);
        alert('Acesso criado.\n\nLoja: ' + d.loja + '\nUsuário: ' + d.usuario + '\nSenha: a que você digitou\n\nEntrada: ' + location.href.replace(/rmd\.html.*$/, '') + (d.loja === 'rmd-parceiros' ? 'parceiro.html' : (d.papel === 'entregador' ? 'entregador' : d.papel === 'cozinha' ? 'cozinha' : 'painel') + '.html?loja=' + d.loja));
        delete st.equipe[d.loja];
        if (d.loja === 'rmd-parceiros') { st.parceiros = null; return carregarParceiros(); }
        await recarregar(); abrirAcessos(d.loja);
      } catch (e) { alert(e.message); }
    } else if (f.id === 'form-anuncio') {
      var x = { id: f.dataset.id || null, tipo: $('#a-tipo').value, loja: $('#a-loja').value || null, titulo: $('#a-titulo').value.trim(), texto: $('#a-texto').value.trim(),
        anunciante: $('#a-anunciante').value.trim() || null, link: $('#a-link').value.trim() || null, cor: $('#a-cor').value, inicio: $('#a-inicio').value || null,
        fim: $('#a-fim').value || null, ordem: Number($('#a-ordem').value) || 0, ativo: $('#a-ativo').checked };
      var antiga = st.anuncios.filter(function (y) { return y.id === x.id; })[0];
      try {
        var img = await lerImagem($('#a-img').files[0]);
        x.imagem_url = img || ($('#a-sem-img') && $('#a-sem-img').checked ? null : (antiga && antiga.imagem_url) || null);
        if (!COM_BANCO) P.conferirAnuncio(x);
        if (x.tipo === 'patrocinador' && !x.anunciante) throw new Error('Informe o nome do patrocinador.');
        await fonte.salvarAnuncio(x);
        st.anuncioEditando = null; toast('Propaganda salva.'); await recarregar();
      } catch (e) { alert(e.message); }
    }
  });

  iniciar();
})();
