type SpecialtySources = {
  defaultSpecialty?: string | null;
  chooseSpecialty?: string | null;
};

/**
 * Especialidade da consulta: a do atributo `specialty` do parceiro; sem ele, a
 * escolhida pelo usuário no seletor; sem nenhuma das duas, a genérica.
 */
export const resolveSpecialty = ({ defaultSpecialty, chooseSpecialty }: SpecialtySources): string =>
  (typeof defaultSpecialty === "string" && defaultSpecialty.trim()) ||
  (typeof chooseSpecialty === "string" && chooseSpecialty.trim()) ||
  "generic";
