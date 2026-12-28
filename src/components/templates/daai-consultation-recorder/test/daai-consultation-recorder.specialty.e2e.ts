import { E2EPage, newE2EPage } from '@stencil/core/testing';
import { apiMockScript } from '../../../../../e2e/helpers/api-mock.helper';

// Especialidade enviada no start (metadata.daai.specialty), guardada em cada
// chunk e enviada no finish (DAAI-1257). A API é simulada (e2e/helpers/api-mock.helper):
// nada sai para a rede.

const RECORDER = 'daai-consultation-recorder';
const APIKEY = 'SANDBOX-e2e';

jest.setTimeout(120000);

type Call = { method: string; path: string; body: any };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const uid = () => Math.random().toString(36).slice(2, 8);

const openPage = async (attrs: string) => {
  const page = await newE2EPage();
  await page.evaluateOnNewDocument(apiMockScript);
  await page.setContent(`<${RECORDER} apikey="${APIKEY}" ${attrs}></${RECORDER}>`);
  await page.waitForChanges();
  return page;
};

const calls = (page: E2EPage): Promise<Call[]> => page.evaluate(() => (window as any).__daai.calls);
const starts = (all: Call[]) => all.filter((c) => c.method === 'POST' && c.path === '/consultations/v2');
const finishes = (all: Call[]) => all.filter((c) => c.method === 'POST' && /\/finish$/.test(c.path));
const lastStartSpecialty = (all: Call[]) => starts(all).pop()?.body?.metadata?.daai?.specialty;
const lastFinishSpecialty = (all: Call[]) => finishes(all).pop()?.body?.specialty;

const waitFor = async <T>(read: () => Promise<T>, label: string, timeout = 30000): Promise<T> => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await read();
    if (value) return value;
    await sleep(200);
  }
  throw new Error(`Tempo esgotado: ${label}`);
};

const hasButton = (page: E2EPage, id: string) =>
  page.evaluate(
    (id: string) => Boolean(document.querySelector('daai-consultation-recorder').shadowRoot.querySelector(`daai-button-with-icon#${id}`)),
    id,
  );

const clickButton = async (page: E2EPage, id: string) => {
  await waitFor(() => hasButton(page, id), `botão #${id}`);
  const button = await page.find(`${RECORDER} >>> daai-button-with-icon#${id}`);
  await button.click();
  await page.waitForChanges();
};

const chooseSpecialty = async (page: E2EPage, title: string) => {
  await clickButton(page, 'specialty');
  await waitFor(
    () =>
      page.evaluate((title: string) => {
        const items = document
          .querySelector('daai-consultation-recorder')
          .shadowRoot.querySelectorAll('daai-specialty li');
        const item = Array.from(items).find((li) => li.textContent.trim() === title) as HTMLElement | undefined;
        if (!item) return false;
        item.click();
        return true;
      }, title),
    `especialidade ${title} no seletor`,
  );
  await page.waitForChanges();
};

const record = async (page: E2EPage) => {
  const before = starts(await calls(page)).length;
  await clickButton(page, 'start-recording');
  await waitFor(async () => starts(await calls(page)).length > before, 'start da consulta');
  await waitFor(() => hasButton(page, 'button-finish'), 'gravação começar');
  await sleep(1500);
};

const finish = async (page: E2EPage, { waitUpload = true } = {}) => {
  const before = finishes(await calls(page)).length;
  await clickButton(page, 'button-finish');
  if (!waitUpload) return before;
  await waitFor(async () => finishes(await calls(page)).length > before, 'finish da consulta', 40000);
  await waitFor(() => hasButton(page, 'new-recording'), 'Novo Registro');
  return before;
};

// Grava uma consulta inteira e volta para o início
const consultation = async (page: E2EPage) => {
  await record(page);
  await finish(page);
  await clickButton(page, 'new-recording');
};

const storedChunkSpecialty = (page: E2EPage) =>
  page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const req = indexedDB.open('chunkUploadDb');
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('chunks')) {
            db.close();
            resolve(null);
            return;
          }
          const all = db.transaction('chunks').objectStore('chunks').getAll();
          all.onsuccess = () => {
            db.close();
            resolve(all.result.length ? all.result[0].specialty : null);
          };
          all.onerror = () => {
            db.close();
            resolve(null);
          };
        };
      }),
  );

describe('daai-consultation-recorder: especialidade da consulta (DAAI-1257)', () => {
  it('o atributo specialty vence o último usado no IndexedDB no start, no chunk e no finish (cenário da DAAI-1249)', async () => {
    const professional = `prof-${uid()}`;

    // Consulta anterior do mesmo profissional, sem atributo, com Psicologia no seletor
    let page = await openPage(`professional="${professional}"`);
    await chooseSpecialty(page, 'Psicologia');
    await record(page);
    await finish(page);
    expect(lastFinishSpecialty(await calls(page))).toBe('psychology');
    await page.close();

    page = await openPage(`professional="${professional}" specialty="intern_medicine"`);
    expect(await hasButton(page, 'specialty')).toBe(false);
    await page.evaluate(() => ((window as any).__daai.chunkFailures = 1));
    await record(page);
    // O chunk final falha uma vez e fica no IndexedDB até o reenvio (10 s)
    await finish(page, { waitUpload: false });
    const chunkSpecialty = await waitFor(() => storedChunkSpecialty(page), 'chunk guardado no IndexedDB');
    await waitFor(async () => finishes(await calls(page)).length > 0, 'finish depois do reenvio', 40000);

    const all = await calls(page);
    expect(lastStartSpecialty(all)).toBe('intern_medicine');
    expect(chunkSpecialty).toBe('intern_medicine');
    expect(lastFinishSpecialty(all)).toBe('intern_medicine');
    await page.close();
  });

  it('com o atributo o seletor fica escondido, e trocar o atributo entre consultas vale para a seguinte', async () => {
    const page = await openPage(`professional="prof-${uid()}" specialty="intern_medicine"`);
    expect(await hasButton(page, 'specialty')).toBe(false);

    await consultation(page);
    let all = await calls(page);
    expect(lastStartSpecialty(all)).toBe('intern_medicine');
    expect(lastFinishSpecialty(all)).toBe('intern_medicine');

    const recorder = await page.find(RECORDER);
    recorder.setProperty('specialty', 'psychology');
    await page.waitForChanges();

    await consultation(page);
    all = await calls(page);
    expect(lastStartSpecialty(all)).toBe('psychology');
    expect(lastFinishSpecialty(all)).toBe('psychology');
    await page.close();
  });

  it('sem atributo, a escolha de um profissional não vaza para outro, e cada um volta ao seu último usado', async () => {
    const professionalA = `prof-a-${uid()}`;
    const professionalB = `prof-b-${uid()}`;
    const page = await openPage(`professional="${professionalA}"`);
    await chooseSpecialty(page, 'Psicologia');
    await consultation(page);
    expect(lastFinishSpecialty(await calls(page))).toBe('psychology');

    // O parceiro monta um componente novo para o profissional B (sem histórico)
    await page.evaluate((professional: string) => {
      const previous = document.querySelector('daai-consultation-recorder');
      const next = document.createElement('daai-consultation-recorder');
      next.setAttribute('apikey', 'SANDBOX-e2e');
      next.setAttribute('professional', professional);
      previous.replaceWith(next);
    }, professionalB);
    await page.waitForChanges();
    await waitFor(() => hasButton(page, 'specialty'), 'seletor de especialidade do profissional B');

    await consultation(page);
    let all = await calls(page);
    expect(lastStartSpecialty(all)).toBe('generic');
    expect(lastFinishSpecialty(all)).toBe('generic');

    // O mesmo componente volta para o profissional A: vale o último usado de A
    const recorder = await page.find(RECORDER);
    recorder.setProperty('professional', professionalA);
    await page.waitForChanges();
    await sleep(500);

    await consultation(page);
    all = await calls(page);
    expect(lastStartSpecialty(all)).toBe('psychology');
    expect(lastFinishSpecialty(all)).toBe('psychology');
    await page.close();
  });

  it('o Iniciar Registro não inicia enquanto a especialidade do profissional carrega', async () => {
    const professionalA = `prof-a-${uid()}`;
    const professionalC = `prof-c-${uid()}`;
    const page = await openPage(`professional="${professionalC}"`);
    await chooseSpecialty(page, 'Clínica Médica');
    await consultation(page);

    const recorder = await page.find(RECORDER);
    recorder.setProperty('professional', professionalA);
    await page.waitForChanges();
    await sleep(500);
    await chooseSpecialty(page, 'Psicologia');
    await consultation(page);

    // Troca para C e clica no mesmo instante, antes de a especialidade de C carregar
    const before = starts(await calls(page)).length;
    await page.evaluate((professional: string) => {
      const element = document.querySelector('daai-consultation-recorder') as any;
      element.professional = professional;
      (element.shadowRoot.querySelector('daai-button-with-icon#start-recording') as HTMLElement).click();
    }, professionalC);
    await sleep(1000);
    expect(starts(await calls(page)).length).toBe(before);

    await consultation(page);
    const all = await calls(page);
    expect(lastStartSpecialty(all)).toBe('intern_medicine');
    expect(lastFinishSpecialty(all)).toBe('intern_medicine');
    await page.close();
  });
});
