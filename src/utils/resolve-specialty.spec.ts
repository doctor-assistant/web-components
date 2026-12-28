import { resolveSpecialty } from "./resolve-specialty";

describe("resolveSpecialty", () => {
  it("o atributo do parceiro vence a escolha do usuário", () => {
    expect(resolveSpecialty({ defaultSpecialty: "intern_medicine", chooseSpecialty: "psychology" })).toBe(
      "intern_medicine",
    );
  });

  it("sem atributo, vale a escolha do usuário", () => {
    expect(resolveSpecialty({ defaultSpecialty: "", chooseSpecialty: "psychology" })).toBe("psychology");
  });

  it("sem atributo nem escolha, é a genérica", () => {
    expect(resolveSpecialty({ defaultSpecialty: "", chooseSpecialty: "" })).toBe("generic");
    expect(resolveSpecialty({})).toBe("generic");
    expect(resolveSpecialty({ defaultSpecialty: null, chooseSpecialty: undefined })).toBe("generic");
  });

  it("texto só com espaços conta como vazio, e o valor sai sem espaços", () => {
    expect(resolveSpecialty({ defaultSpecialty: "   ", chooseSpecialty: " psychology " })).toBe("psychology");
    expect(resolveSpecialty({ defaultSpecialty: " ", chooseSpecialty: " " })).toBe("generic");
  });

  it("ignora valores que não são texto", () => {
    expect(resolveSpecialty({ defaultSpecialty: 42 as unknown as string, chooseSpecialty: "psychology" })).toBe(
      "psychology",
    );
  });
});
