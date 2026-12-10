const CACHE_KEY = 'hexa-studio-last-job-v1';
const fallbackCatalog = [
  ['chatgpt', 'ChatGPT · Codex'], ['claude-opus', 'Claude Opus 5.5'], ['claude-sonnet', 'Claude Sonnet 5.5'],
  ['gemini-neon', 'Gemini 4 Neon'], ['gemini-carbon', 'Gemini 4 Carbon'], ['gemini-hydrogen', 'Gemini 4 Hydrogen'],
].map(([id, label]) => ({ id, label, enabled: false }));

export function mountAiGenerator(root, { api, token, context, apply, isLocked }) {
  const $ = id => root.querySelector('#' + id);
  const form = $('ai-script-form'), select = $('ai-model'), ask = $('ai-generate'), status = $('ai-status');
  const abort = new AbortController();
  let online = false, busy = false, models = fallbackCatalog, timer, latest, submitted;
  let generationStartedAt = Date.now();

  const say = (message, error = false) => {
    if (!abort.signal.aborted) {
      status.textContent = message;
      status.dataset.error = String(error);
    }
  };
  async function request(route, body) {
    const res = await fetch(api + '/api/studio-scripts/' + route, {
      signal: abort.signal, cache: 'no-store',
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(payload.error || 'No se pudo abrir el generador de HEXA.');
      error.status = res.status;
      throw error;
    }
    return payload;
  }
  function lock() {
    ask.disabled = busy || isLocked() || !models.some(model => model.enabled && model.id === select.value);
    for (const node of [select, $('ai-topic'), $('ai-seconds'), $('ai-context')]) node.disabled = busy || isLocked();
    $('ai-use').disabled = !latest || isLocked() || busy;
  }
  function showModels() {
    const previous = select.value;
    const placeholder = new Option('Elige un modelo', '');
    placeholder.disabled = true;
    select.replaceChildren(placeholder, ...models.map(model => {
      const option = new Option(model.label + (model.enabled ? '' : ' · sin conexión'), model.id);
      option.disabled = !model.enabled;
      return option;
    }));
    select.value = models.some(model => model.id === previous && model.enabled) ? previous
      : models.find(model => model.enabled)?.id ?? '';
    lock();
  }
  async function refresh() {
    try {
      const response = await request('models');
      if (abort.signal.aborted) return;
      online = response.online === true;
      models = response.models;
      showModels();
      if (!busy && !latest) {
        say(online ? models.some(model => model.enabled) ? 'Elige un modelo y escribe el tema. No cambiaremos a otro.' :
          'Panteón conectado, pero no detecta una sesión de modelos.' :
          'El Panteón está desconectado. El guion manual sigue disponible.');
      }
    } catch (err) {
      if (abort.signal.aborted) return;
      models = fallbackCatalog;
      showModels();
      if (!busy && !latest) say(err.message, true);
    }
  }
  function writeDraft(draft, model) {
    latest = draft;
    $('ai-output').hidden = false;
    $('ai-result-title').textContent = draft.title;
    $('ai-result-cover').textContent = draft.cover;
    $('ai-result-model').textContent = models.find(m => m.id === model)?.label || 'Modelo seleccionado';
    $('ai-result-caption').value = draft.caption + '\n\n' + draft.hashtags.join(' ');
    $('ai-result-review').textContent = draft.review.join(' · ');
    lock();
  }
  function useDraft() {
    if (!latest || isLocked() || busy) return false;
    if (submitted?.selection !== context().selection) {
      say('Vuelve al modo o al partido donde pediste este guion y toca «Usar en teleprompter».', true);
      return false;
    }
    apply(latest);
    say('Título y guion cargados en el teleprompter. Revisa el borrador antes de grabar.');
    return true;
  }
  function stopWaiting() {
    busy = false;
    clearTimeout(timer);
    try { sessionStorage.removeItem(CACHE_KEY); } catch {}
    lock();
  }
  async function poll() {
    if (abort.signal.aborted || !submitted?.id) return;
    if (Date.now() - generationStartedAt > 460000) {
      stopWaiting();
      say('La solicitud tardó demasiado. No volví a enviarla.', true);
      return;
    }
    try {
      const data = await request('jobs/' + encodeURIComponent(submitted.id));
      if (abort.signal.aborted) return;
      if (data.state === 'queued' || data.state === 'running') {
        say(data.state === 'queued' ? 'En espera del Panteón…' : 'Redactando con ' + (models.find(m => m.id === data.model)?.label ?? 'el modelo elegido') + '…');
        timer = setTimeout(poll, 2750);
        return;
      }
      stopWaiting();
      if (data.state !== 'done' || !data.result) {
        say(data.error || 'No se completó el guion. No se usó otro modelo.', true);
        return;
      }
      writeDraft(data.result, data.model);
      if (submitted.selection === context().selection && submitted.revision === context().revision && !isLocked()) useDraft();
      else say('Guion listo. Toca «Usar en teleprompter» cuando quieras aplicarlo.');
    } catch (err) {
      if (abort.signal.aborted) return;
      if ([401, 403, 404].includes(err.status)) {
        stopWaiting();
        say('Este borrador ya no está disponible para tu sesión. No se volvió a generar.', true);
        return;
      }
      // Keep the job ID and never submit a second model call during a brief disconnection.
      say('No pude consultar el estado. Volveré a comprobarlo sin mandar otro guion.', true);
      timer = setTimeout(poll, 6500);
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (ask.disabled) return;
    const snapshot = context();
    const topic = $('ai-topic').value.trim() || snapshot.defaultTopic;
    if (!topic || topic.length < 3) {
      say('Escribe un tema, por ejemplo «¿Cómo cambió mi forma de jugar al ser papá?».', true);
      $('ai-topic').focus();
      return;
    }
    busy = true;
    lock();
    say('Enviando al Panteón…');
    try {
      const job = await request('jobs', {
        model: select.value, topic, mode: snapshot.mode, seconds: Number($('ai-seconds').value),
        context: [snapshot.sourceContext, $('ai-context').value.trim()].filter(Boolean).join('\n').slice(0, 2500),
      });
      if (abort.signal.aborted) return;
      submitted = { id: job.id, selection: snapshot.selection, revision: snapshot.revision };
      latest = null; $('ai-output').hidden = true;
      generationStartedAt = Date.now();
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ id: submitted.id, selection: submitted.selection, at: generationStartedAt })); } catch {}
      poll();
    } catch (err) {
      if (!abort.signal.aborted) {
        busy = false;
        lock();
        say(err.message, true);
      }
    }
  });
  select.addEventListener('change', lock);
  $('ai-use').addEventListener('click', useDraft);
  $('ai-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('ai-result-caption').value);
      say('Caption y etiquetas copiados.');
    } catch {
      $('ai-result-caption').select();
      say('El texto está seleccionado para copiarlo.');
    }
  });
  $('ai-refresh').addEventListener('click', refresh);
  try {
    const saved = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? 'null');
    if (saved?.id && Date.now() - saved.at < 460000) {
      busy = true; submitted = saved; generationStartedAt = saved.at; poll();
    }
  } catch {}
  showModels();
  refresh();
  const refreshTimer = setInterval(refresh, 20000);
  return {
    lock,
    dispose() {
      abort.abort();
      clearTimeout(timer);
      clearInterval(refreshTimer);
    },
  };
}
