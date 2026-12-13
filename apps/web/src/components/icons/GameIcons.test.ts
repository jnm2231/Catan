import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DEV_CARD_KIND_ORDER } from "../../lib/dev-card-stacks.js";
import { DevCardArt } from "./DevCardArt.js";
import { RESOURCES } from "../../lib/resources.js";
import { BuildingIcon, PipDieFace, ResourceIcon, type BuildingIconKind } from "./GameIcons.js";

it("keeps all inventory signs distinct at port size without external images", () => {
  const signs = RESOURCES.map(({ key }) =>
    renderToStaticMarkup(createElement(ResourceIcon, { kind: key, size: 16 })).split("<g")[1]);
  expect(new Set(signs).size).toBe(5);
  for (const sign of signs) {
    expect(sign).toContain("<path");
    expect(sign).not.toContain("<image");
  }
});

it("uses the chosen seat ink on the three physical pieces", () => {
  for (const kind of ["city", "settlement", "road"] as const satisfies readonly BuildingIconKind[]) {
    const piece = renderToStaticMarkup(createElement(BuildingIcon, { kind, color: "#267bbd" }));
    expect(piece).toContain("#267bbd");
    expect(piece).toContain("#fff6df");
  }
});

it("paints the correct number of pips and announces each final die once", () => {
  for (let value = 1; value <= 6; value++) {
    const die = renderToStaticMarkup(createElement(PipDieFace, { value }));
    expect(die.match(/<circle/g)).toHaveLength(value);
    expect(die).toContain(`class="sr-only">${value}<`);
    expect(renderToStaticMarkup(createElement(PipDieFace, { value, hideSrText: true }))).not.toContain("sr-only");
  }
});

it("gives each development card a distinct inline print", () => {
  const prints = DEV_CARD_KIND_ORDER.map((kind) =>
    renderToStaticMarkup(createElement(DevCardArt, { kind })));
  expect(new Set(prints).size).toBe(5);
  for (const print of prints) {
    expect(print).not.toContain("<image");
    expect(print).toContain("#fff6df");
    expect(print).toContain("aria-hidden");
  }
});
