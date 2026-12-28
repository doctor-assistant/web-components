import state from "../store";
import { getSpecialtiesByProfessionalId, saveSpecialtyByProfessionalId } from "./indexDb";

// Cada carga ganha um número; só a mais recente pode gravar no estado, para que
// uma leitura lenta do IndexedDB de um profissional anterior não sobrescreva a
// do atual.
let loadSequence = 0;
let pendingLoad: Promise<void> = Promise.resolve();

/**
 * Prepara a especialidade para o profissional que vai gravar. Começa do zero
 * (nada fica da montagem ou do profissional anterior): com o atributo
 * `specialty`, vale ele; sem o atributo, carrega a última especialidade que
 * esse profissional escolheu neste navegador. Enquanto carrega,
 * `state.isSpecialtyLoading` fica true e o Iniciar Registro espera.
 */
export function loadSpecialtyForProfessional(professional: string, attributeSpecialty?: string): Promise<void> {
  const sequence = ++loadSequence;
  const attribute = typeof attributeSpecialty === "string" ? attributeSpecialty.trim() : "";
  state.defaultSpecialty = attribute;
  state.chooseSpecialty = "";
  state.specialtyTitle = "";

  if (attribute || !professional) {
    state.isSpecialtyLoading = false;
    pendingLoad = Promise.resolve();
    return pendingLoad;
  }

  state.isSpecialtyLoading = true;
  const load = async () => {
    try {
      const { mostRecentSpecialty } = await getSpecialtiesByProfessionalId(professional);
      if (sequence === loadSequence && mostRecentSpecialty) {
        state.chooseSpecialty = mostRecentSpecialty.id;
        state.specialtyTitle = mostRecentSpecialty.title;
      }
    } finally {
      if (sequence === loadSequence) state.isSpecialtyLoading = false;
    }
  };
  pendingLoad = load();
  return pendingLoad;
}

/** Resolve quando a especialidade do profissional atual terminou de carregar. */
export const specialtyReady = (): Promise<void> => pendingLoad;

/** Escolha do usuário no seletor: vale na hora e passa a ser a última usada. */
export function chooseSpecialtyForProfessional(
  professional: string,
  specialty: { id: string; title: string },
): Promise<void> {
  loadSequence++;
  pendingLoad = Promise.resolve();
  state.chooseSpecialty = specialty.id;
  state.specialtyTitle = specialty.title;
  state.isSpecialtyLoading = false;
  return saveSpecialtyByProfessionalId(professional, specialty.id);
}
