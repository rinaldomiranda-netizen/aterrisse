/* Comum a todas as páginas do Mini Delivery Aterrisse:
   - permite instalar como aplicativo (PWA). O navegador só libera isso em https ou em localhost;
   - envia erros técnicos da tela para o desenvolvedor RMD (sem dados de clientes; o servidor ainda limpa e-mails e números). */
(function () {
  'use strict';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* sem app instalável, o site funciona igual */ });
  }

  if (!window.AterrisseBackend) return;
  var api = window.AterrisseBackend.criar(window.ATERRISSE_CONFIG);
  // ATERRISSE_PAGINA: nas pastas demo-*/ o endereço termina em "/", então a página diz quem ela é
  var pagina = (window.ATERRISSE_PAGINA || location.pathname.split('/').pop() || 'index.html').slice(0, 60);

  // Pastas demo-*/ usam <base href="../">: links "#..." seguiriam a base e sairiam do app; aqui ficam na própria página.
  if (window.ATERRISSE_APP_DEMO) {
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('a[href^="#"]');
      if (!a) return;
      ev.preventDefault();
      location.hash = a.getAttribute('href');
    });
  }

  // ---- vitrine de demonstração (?demo=1): só um aviso "DEMONSTRAÇÃO"; cada tela mostra só a sua função, igual ao real.
  //      "Recomeçar" fica só no painel da loja. Ícone "DEMO" instalável.
  if (window.ATERRISSE_CONFIG && window.ATERRISSE_CONFIG.VITRINE) {
    var tela = /painel/.test(pagina) ? 'painel' : /entregador/.test(pagina) ? 'entregador' : /cozinha/.test(pagina) ? 'cozinha' : 'cardapio';
    var link = document.querySelector('link[rel="manifest"]');
    // nas pastas demo-*/ (um app separado por tela) o manifesto já é o da pasta
    if (link && !window.ATERRISSE_APP_DEMO) link.setAttribute('href', 'manifest-demo-' + tela + '.webmanifest');
    var barra = document.createElement('div');
    barra.className = 'barra-vitrine';
    barra.setAttribute('role', 'navigation');
    barra.setAttribute('aria-label', 'Demonstração');
    barra.innerHTML = '<span class="vitrine-titulo">🎬 DEMONSTRAÇÃO · ' + (tela === 'cardapio' ? 'use nomes e endereços de exemplo' : 'dados de exemplo') + '</span>' +
      (tela === 'painel' ? '<span class="vitrine-botoes"><button class="btn btn-linha btn-peq" type="button" id="vitrine-recomecar">↺ Recomeçar demonstração</button></span>' : '');
    document.body.insertBefore(barra, document.body.firstChild);
    if (tela === 'painel') document.getElementById('vitrine-recomecar').addEventListener('click', function () {
      if (!confirm('Recomeçar a demonstração com os pedidos de exemplo do início?')) return;
      Promise.resolve(api.recomecarVitrine ? api.recomecarVitrine() : null).then(function () { location.reload(); }, function (e) { alert(e.message || 'Não foi possível recomeçar.'); });
    });
  }
  var enviados = {}, total = 0;

  function enviar(mensagem, detalhe) {
    mensagem = String(mensagem || '').slice(0, 300);
    if (!mensagem || enviados[mensagem] || total >= 10) return; // no máximo 10 por visita, sem repetir
    enviados[mensagem] = true; total++;
    try { api.registrarErro(pagina, mensagem, String(detalhe || '').slice(0, 1000)).catch(function () { /* sem rede: deixa para lá */ }); } catch (e) { /* idem */ }
  }

  window.addEventListener('error', function (ev) {
    if (!ev.message) return;
    enviar(ev.message, (ev.filename || '').split('/').pop() + ':' + ev.lineno + ':' + ev.colno);
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason || {};
    if (r.codigo && r.codigo !== 'ERRO') return; // recusas normais do servidor (validação, permissão) não são erro do sistema
    enviar('Promessa recusada: ' + (r.message || r), r.stack ? String(r.stack).split('\n').slice(0, 3).join(' | ') : '');
  });
  window.AterrisseErros = { enviar: enviar };

  // ---- Monitoramento da RMD (pedido do Rinaldo, 30/11/2026): conta UMA abertura de página por visita.
  //      Só a contagem (loja, página, endereço coletivo ou próprio). Nada da pessoa. Demonstração não conta.
  (function contarAcesso() {
    if (api.modo !== 'supabase' || !api.registrarAcesso || (window.ATERRISSE_CONFIG && window.ATERRISSE_CONFIG.VITRINE)) return;
    var host = location.hostname;
    var proprio = /[?&]proprio=1\b/.test(location.search) ||
      (/\.github\.io$/.test(host) && host !== 'rmd-pedesul.github.io' && host !== 'rinaldomiranda-netizen.github.io');
    var arq = pagina.replace(/\?.*$/, '');
    var tipo = /painel/.test(arq) ? 'painel' : /cozinha/.test(arq) ? 'cozinha' : /entregador/.test(arq) ? 'entregador' :
      /parceiro/.test(arq) ? 'parceiro' : /loja/.test(arq) ? 'cardapio' : (/^(index\.html)?$/.test(arq) ? (proprio ? 'cardapio' : 'vitrine') : null);
    if (!tipo) return;
    var loja = api.loja || '';
    var daEquipe = tipo === 'painel' || tipo === 'cozinha' || tipo === 'entregador' || tipo === 'parceiro';
    // dono ou equipe da loja abrindo o próprio cardápio (já entrou antes neste aparelho): é uso da loja, não visita de cliente
    if (tipo === 'cardapio' && loja && loja !== 'rmd') {
      try { if (api._sessao && api._sessao()) { tipo = 'painel'; daEquipe = true; } } catch (e) { /* segue como cliente */ }
    }
    function hojeTxt() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
    // "pessoa nova hoje": o aparelho guarda só a DATA da última vez que contou (nenhum código vai ao servidor)
    function primeiraVezHoje(grupo) {
      var k = 'pedesul_visto_' + grupo + '_' + loja, h = hojeTxt();
      try { if (localStorage.getItem(k) === h) return false; localStorage.setItem(k, h); return true; } catch (e) { return false; }
    }
    function umaVezPorVisita(k) {
      try { if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, '1'); } catch (e) { /* sem armazenamento: conta assim mesmo */ }
      return true;
    }
    function enviarAcesso(evento, nova) {
      try { api.registrarAcesso(tipo, proprio, evento, nova).catch(function () { /* sem rede: deixa para lá */ }); } catch (e) { /* idem */ }
    }
    function logado() { try { return !!(api._sessao && api._sessao()); } catch (e) { return false; } }
    function equipeEntrou() {
      if (umaVezPorVisita('pedesul_entrou_' + tipo + '_' + loja)) enviarAcesso('entrou', primeiraVezHoje('equipe'));
    }

    // 1) abriu a página (uma vez por visita); cliente: conta também a pessoa do dia
    if (umaVezPorVisita('pedesul_contado_' + tipo + '_' + loja)) enviarAcesso('abriu', daEquipe ? false : primeiraVezHoje('cliente'));
    if (!daEquipe) return;

    // 2) equipe da loja: conta quando está DENTRO (já entrou antes, ou acabou de entrar com usuário e senha)
    if (logado()) equipeEntrou();
    var proto = api.constructor && api.constructor.prototype;
    if (proto && proto.entrar && !proto.entrar._contaAcesso) {
      var original = proto.entrar;
      proto.entrar = function () {
        return original.apply(this, arguments).then(function (r) { equipeEntrou(); return r; });
      };
      proto.entrar._contaAcesso = true;
    }
    // 3) com a tela aberta e a pessoa dentro: um aviso a cada 30 minutos (mostra em que horários a loja trabalha)
    setInterval(function () {
      if (logado() && (typeof document.hidden === 'undefined' || !document.hidden)) enviarAcesso('ativo', false);
    }, 30 * 60 * 1000);
  })();
})();
