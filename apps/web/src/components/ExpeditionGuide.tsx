import { useId, useState, useLayoutEffect, useRef } from "react";
import { Dialog } from "./Dialog.js";
import { TerrainDefs } from "./board/TerrainArt.js";
import { RoadPiece, TownPiece } from "./board/PieceArt.js";
import { IslandMedal, PirateMark, RobberMark } from "./icons/PieceMarks.js";
import { ResourceIcon } from "./icons/GameIcons.js";
import "../styles/guide.css";

const horizons = [
  ["Continente", "Zarpa desde la costa",
    "El mapa está a la vista desde el primer turno. Coloca tus dos poblados iniciales en el continente. Si estás en la costa, puedes elegir Usar barco en lugar del camino inicial.",
    "En la sala puedes fijar entre dos y cinco islas, cambiar la extensión del mar o dejar ambas opciones al azar. Con la misma configuración y semilla puedes volver al mismo mapa."],
  ["Construir", "De camino a barco",
    "Cada barco cuesta una madera y una lana. Tienes 15. Colócalo sobre una arista libre del mar junto a un edificio o barco tuyo. En la costa, camino y barco comparten el mismo espacio.",
    "Para sumar caminos y barcos en una ruta continua, coloca un poblado o ciudad propios en la unión. Una construcción rival corta el paso. La carta de carreteras admite dos tramos gratuitos, incluso uno de cada tipo."],
  ["Movimiento", "Un extremo abierto",
    "Tras tirar, entra en Construir y elige Mover un barco. Selecciona un barco y después su nueva posición. Puedes hacerlo una vez por turno con un barco de un turno anterior.",
    "El extremo libre no toca otro barco ni un edificio tuyo. Al retirar el barco, el destino debe seguir conectado a tu red marítima. Los barcos de una ruta cerrada quedan fijos."],
  ["Pirata", "Bloquea una travesía",
    "Al sacar un 7, resuelve los descartes. Después elige Ladrón o Pirata. También puedes elegir al jugar un caballero. El ladrón actúa en tierra. El pirata se mueve a otra casilla de mar o se retira al borde.",
    "Roba una carta al azar a un rival con un barco junto al pirata. Nadie puede colocar ni mover barcos desde o hacia las seis aristas de esa casilla. Las rutas existentes siguen contando."],
  ["Oro", "Elige la producción",
    "Cuando sale el número de una mina de oro, cada poblado adyacente recibe un recurso a elección. Una ciudad recibe dos, que pueden ser diferentes. El ladrón bloquea la producción.",
    "Elige una carta cada vez entre las disponibles en el banco. Si hay varias personas, las elecciones empiezan por quien tiene el turno y siguen el orden de juego."],
  ["Victoria", "La primera llegada",
    "Tu primer poblado en cada isla menor vale 1 PV por el poblado y 2 PV adicionales por la isla. Los recibes aunque alguien llegara antes. Mejorar a ciudad conserva la bonificación.",
    "Por ejemplo, una ciudad y un poblado en la misma isla suman 5 PV. En dos islas distintas sumarían 7 PV. Ganas al alcanzar la meta en tu turno. Horizontes propone 14 PV."],
] as const;
const expanded = [
  ["Preparación", "Más espacio en la mesa",
    "Elige cinco o seis plazas para usar el continente ampliado. Tiene 30 terrenos y 11 puertos. Puedes combinarlo con Horizontes y conservar la misma secuencia de turnos.",
    "Todos colocan un poblado y un camino por orden. La segunda ronda empieza por la última persona y sigue en sentido inverso. Obtienes los recursos de los terrenos productivos de tu segundo poblado."],
  ["Turnos", "Una persona por turno",
    "En cada turno, quien juega tira los dados. Todos cobran la producción de sus poblados y ciudades. Quien tiene el turno puede comerciar, construir y jugar cartas antes de pasar al siguiente.",
    "Entre turnos puedes responder a ofertas y participar en descartes. Espera a tu turno para construir. La meta inicial es de 10 PV en el juego base y de 14 con Horizontes."],
] as const;

function Chart({ page, large }: {page:number; large:boolean}) {
  const id = useId();
  const color = "#e65332";
  const x = 32*Math.sqrt(3);
  const a = {x:-x,y:-32}, b = {x:0,y:-64}, c = {x,y:-32};
  const tile = (type:string, col:number, row:number) =>
    <use key={col+","+row} href={"#"+id+"-"+type} x={col*x} y={row*96}/>;
  if (large) {
    const types = ["forest","hills","pasture","mountains","fields","desert"];
    return <svg viewBox="-355 -365 710 730" role="img" aria-label="Continente ampliado de treinta terrenos">
      <TerrainDefs prefix={id}/>
      {[3,4,5,6,5,4,3].map((n,r)=>Array.from({length:n},(_,j)=>
        tile(types[(r === 1 || r === 5) && j === 1 ? 5 : (j*3+r*2)%5]!,j*2-n+1,r-3)))}
      <TownPiece center={{x:-2*x,y:-32}} colorHex={color}/>
      <TownPiece center={{x:2*x,y:32}} colorHex="#3185cd" city={page===1}/>
    </svg>;
  }
  return <svg viewBox="-180 -170 360 340" role="img" aria-label={horizons[page]![1]}>
    <TerrainDefs prefix={id}/>
    {tile("sea",0,0)}{tile("sea",-1,-1)}{tile("sea",1,-1)}
    {tile("forest",-2,0)}{tile("pasture",-1,1)}{tile("sea",1,1)}{tile("gold",2,0)}
    <RoadPiece pA={{x:-2*x,y:-64}} pB={a} colorHex={color}/>
    <RoadPiece ship pA={a} pB={b} colorHex={color}/>
    {page!==2 && <RoadPiece ship pA={b} pB={c} colorHex={color}/>}
    <TownPiece center={a} colorHex={color}/>
    {page===2 && <g fill="none" stroke="#ffe190" strokeWidth="3">
      <circle cx="0" cy="-64" r="10"/><path strokeDasharray="5 5" d="M8-80Q47-112 78-74"/>
      <path d="M67-77 79-72 80-85"/></g>}
    {page===3 && <><PirateMark/><g transform="translate(-110 0)"><RobberMark/></g></>}
    {page>=4 && <TownPiece center={c} city={page===4} colorHex={color}/>}
    {page===4 && <g transform="translate(111 0)"><circle r="21" fill="#fff6df"/>
      <text y="8" textAnchor="middle" fill="#143b40" fontFamily="Georgia" fontWeight="bold" fontSize="24">9</text></g>}
    {page===5 && <g transform="translate(82 75) scale(1.7)"><IslandMedal/><g transform="translate(18 0)"><IslandMedal/></g></g>}
  </svg>;
}

export default function ExpeditionGuide({ large, close }: {large:boolean; close:()=>void}) {
  const chapters = large ? expanded : horizons;
  const pageRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  useLayoutEffect(()=>{
    const scroller = pageRef.current?.parentElement;
    if (scroller) scroller.scrollTop=0;
  },[page]);
  const [label, title, lead, detail] = chapters[page]!;
  return <Dialog title={large ? "Mesa ampliada" : "Horizontes"} onClose={close} className="expedition"
    footer={<>
      <button className="plain-btn" type="button" disabled={!page} onClick={()=>setPage(page-1)}>Anterior</button>
      <span>{page+1} / {chapters.length}</span>
      <button className="plain-btn" type="button" onClick={()=>page+1===chapters.length?close():setPage(page+1)}>
        {page+1===chapters.length?"Cerrar guía":"Siguiente"}</button>
    </>}>
    <nav aria-label="Índice del manual">{chapters.map(([name],i)=>
      <button type="button" key={name} aria-current={page===i?"page":undefined} onClick={()=>setPage(i)}>{name}</button>)}</nav>
    <div ref={pageRef} key={page} className="guide-page">
      <figure><Chart large={large} page={page}/></figure>
      <article aria-live="polite">
        <small>0{page+1} / {label}</small>
        <h3>{title}</h3>
        <p>{lead}</p>
        {!large && page===1 && <div className="ship-price">
          <ResourceIcon kind="lumber" size={30}/> 1 madera <span>+</span><ResourceIcon kind="wool" size={30}/> 1 lana
        </div>}
        <p>{detail}</p>
      </article>
    </div>
  </Dialog>;
}
