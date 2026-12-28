/**
 * Script injetado antes de qualquer outro na página de teste: troca o fetch da
 * API do DAAI por respostas falsas e guarda cada chamada em window.__daai.calls,
 * e troca o microfone por um oscilador. Nada sai para a rede, e não precisa de
 * API_KEY.
 *
 * Controles em window.__daai:
 * - chunkFailures: quantos uploads de chunk respondem 500 antes de passar;
 * - specialtiesDelayMs: atraso da lista de especialidades (GET /specialties).
 */
export const apiMockScript = `
(() => {
  window.__daai = { calls: [], chunkFailures: 0, specialtiesDelayMs: 0 };
  const realFetch = window.fetch.bind(window);
  const json = (body, status) =>
    new Response(JSON.stringify(body), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' },
    });
  window.fetch = async (input, init) => {
    init = init || {};
    const url = typeof input === 'string' ? input : input.url;
    if (url.indexOf('apim.doctorassistant.ai') === -1) return realFetch(input, init);
    const method = (init.method || 'GET').toUpperCase();
    let body = null;
    if (typeof init.body === 'string') {
      try { body = JSON.parse(init.body); } catch (e) { body = init.body; }
    }
    const path = url.replace(/^https:\\/\\/apim\\.doctorassistant\\.ai\\/api\\/(sandbox|production)/, '');
    window.__daai.calls.push({ method, path, body });

    if (path === '/specialties') {
      if (window.__daai.specialtiesDelayMs) {
        await new Promise((r) => setTimeout(r, window.__daai.specialtiesDelayMs));
      }
      return json({
        specialties: {
          generic: { title: 'SOAP Generalista' },
          psychology: { title: 'Psicologia' },
          intern_medicine: { title: 'Clínica Médica' },
        },
      });
    }
    if (method === 'POST' && path === '/consultations/v2') {
      const n = window.__daai.calls.filter((c) => c.path === '/consultations/v2').length;
      return json({ id: 'c-' + n, recording: { id: 'r-' + n } }, 201);
    }
    if (method === 'POST' && /\\/chunks$/.test(path)) {
      if (window.__daai.chunkFailures > 0) {
        window.__daai.chunkFailures -= 1;
        return json({ message: 'falha simulada' }, 500);
      }
      return json({}, 201);
    }
    if (method === 'POST' && /\\/finish$/.test(path)) {
      return json({ id: path.split('/')[3] });
    }
    return json({ message: 'não simulado' }, 404);
  };

  navigator.mediaDevices.getUserMedia = () => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const destination = audioContext.createMediaStreamDestination();
    oscillator.connect(destination);
    oscillator.start();
    return Promise.resolve(destination.stream);
  };
})();
`;
