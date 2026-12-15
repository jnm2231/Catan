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
    const port=host.view().board.ports[0]!;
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
  } finally { await Promise.all(clients.map(c=>c.close())); }
});
