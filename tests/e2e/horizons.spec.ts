import { test, expect } from "@playwright/test";
import { observeGame, tapBoard } from "./match.js";

for (const seats of [3,6]) test("Horizontes · " + seats + " plazas",async ({browser})=>{
  test.setTimeout(90000);
  const clients = await Promise.all(Array.from({length:seats},(_,i)=>browser.newContext(i===0 ?
    {viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"} :
    {viewport:{width:1366,height:768},reducedMotion:"reduce"})));
  try {
    const players = (await Promise.all(clients.map(c=>c.newPage()))).map(observeGame);
    const host=players[0]!, page=host.page;
    await page.goto("/");
    await page.getByLabel("Tu nombre en la partida").fill("Marina");
    await page.getByLabel("Capacidad de la sala").selectOption(String(seats));
    await page.getByLabel("Horizontes",{exact:true}).check();
    await page.getByRole("button",{name:"Crear nueva partida"}).click();
    await expect(page.getByTestId("ws-status")).toHaveText("En vivo");
    await expect(page.getByLabel("Puntos para la victoria")).toHaveValue("14");
    await page.getByLabel("Puntos para la victoria").selectOption("16");
    await page.getByLabel("Orden inicial aleatorio").uncheck();
    await page.getByLabel("Islas menores").selectOption("4");
    await page.getByLabel("Extensión marítima").selectOption("normal");
    await page.getByLabel("Semilla opcional").fill("puerto");
    await page.getByLabel("Semilla opcional").press("Enter");
    for(const [i,p] of players.slice(1).entries()){
      await p.page.goto(page.url());
      await p.page.getByLabel("Elige tu nombre para entrar").fill("Tripulante "+i);
      await p.page.getByRole("button",{name:"Unirse a la sala"}).click();
      await expect(p.page.getByTestId("ws-status")).toHaveText("En vivo");
      await expect(p.page.getByLabel("Islas menores")).toHaveValue("4");
    }
    await page.getByTestId("start-game-btn").click();
    await expect(page.getByTestId("board-screen")).toBeVisible();
    expect(host.view().victoryPointsToWin).toBe(16);
    expect(new Set(host.view().board.hexes.map(h=>h.island).filter(Boolean)).size).toBe(4);
    await expect(page.locator("[data-pirate]")).toHaveCount(1);
    const port=host.view().board.ports.find(p=>p.seaHexId!==host.view().board.pirateHexId)!;
    await tapBoard(page,'[data-play-target="'+port.vertices[0]+'"]');
    await page.getByRole("button",{name:"Usar barco"}).tap();
    await tapBoard(page,'[data-legal-edge="true"]');
    await expect.poll(()=>host.view().navigation?.stock).toBe(14);
    await page.reload();
    await expect(page.getByTestId("board-screen")).toBeVisible();
    expect(host.view().navigation?.stock).toBe(14);
    await page.getByTestId("open-build-btn").click();
    await expect(page.getByTestId("build-ship-btn")).toBeVisible();
    await expect(page.locator(".project-option")).toHaveCount(5);
    await expect(players[1]!.page.getByTestId("turn-banner")).toContainText("Tu turno");
    if (seats===3 && process.env.HEXIA_E2E_PREVIEW==="1") {
      await page.getByTestId("build-panel").getByRole("button",{name:"Cerrar"}).tap();
      for (const p of [...players.slice(1),...players.slice().reverse()]) {
        await expect(p.page.getByTestId("turn-banner")).toContainText("Tu turno");
        await tapBoard(p.page,'[data-legal-vertex="true"]');
        await expect.poll(()=>p.view().setupSubStep).toBe("PLACE_ROAD");
        await tapBoard(p.page,'[data-legal-edge="true"]');
        await expect.poll(()=>p.view().setupSubStep).not.toBe("PLACE_ROAD");
      }
      await page.getByTestId("roll-dice-btn").tap();
      await expect.poll(()=>host.view().phase).not.toBe("PRE_ROLL");
      if (host.view().phase==="MOVE_ROBBER") {
        await page.getByRole("button",{name:"Pirata",exact:true}).tap();
        await page.getByRole("button",{name:"Retirar pirata"}).tap();
      }
      await expect.poll(()=>host.view().phase).toBe("MAIN");
      await page.getByTestId("devtools-toggle-btn").tap();
      await page.getByLabel("Construir gratis").tap();
      await expect.poll(()=>host.view().previewTools?.freeBuild).toBe(true);
      await page.getByTestId("preview-tools").getByRole("button",{name:"Cerrar"}).tap();
      if (host.view().navigation?.moves.length) {
        await page.getByTestId("open-build-btn").tap();
        await page.getByRole("button",{name:"Mover un barco"}).tap();
        await page.locator("[data-play-target]").first().tap();
        await tapBoard(page,'[data-legal-edge="true"]');
        await expect.poll(()=>host.view().navigation?.moves.length).toBe(0);
      }
      await page.getByTestId("open-build-btn").tap();
      await page.getByTestId("build-ship-btn").tap();
      await tapBoard(page,'[data-legal-edge="true"]');
      await expect.poll(()=>host.view().navigation?.stock).toBe(13);
    }
  } finally { await Promise.all(clients.map(c=>c.close())); }
});

test("illustrated manuals are independent of room settings", async ({page})=>{
  await page.goto("/");
  for (const width of [390,1366]) {
    await page.setViewportSize({width,height:768});
    for (const name of ["Mesa ampliada","Horizontes"]) {
      await page.getByRole("button",{name:"Manual de "+name}).click();
      const guide = page.getByRole("dialog",{name});
      await expect(guide.getByRole("img")).toBeVisible();
      const chapters = guide.getByRole("navigation").getByRole("button");
      for (let i=0;i<await chapters.count();i++) {
        await chapters.nth(i).click();
        await expect(chapters.nth(i)).toHaveAttribute("aria-current","page");
        expect(await guide.evaluate(n=>n.scrollWidth<=n.clientWidth)).toBe(true);
      }
      await guide.getByRole("button",{name:"Cerrar guía"}).click();
      await expect(page.getByLabel("Horizontes",{exact:true})).not.toBeChecked();
    }
  }
});
