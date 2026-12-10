'use strict';
export const editorial = {
 nfl: {
   post:[
    ['GANCHO','Las yardas no cuentan todo','Dallas hizo quinientas diez yardas. Green Bay, cuatrocientas quince. Y aun así, a diez minutos del final, Dallas perdía por treinta y dos puntos. Si miras solo la columna de yardas, te pierdes el partido.',48,32],
    ['LA PRUEBA','27–0 antes del descanso','La primera serie ya te avisa: doce jugadas, setenta y cinco yardas, casi ocho minutos y touchdown de Aaron Jones. Y antes del descanso, Darnell Savage devuelve una intercepción sesenta y cuatro yardas para el veintisiete a cero. Esos puntos no salen de las yardas ofensivas de Green Bay.',27,0],
    ['EL CONTRASTE','Love necesitó 21 pases','Jordan Love necesitó veintiún pases para lanzar tres touchdowns. Cuando encontró a Romeo Doubs para el cuarenta y ocho a dieciséis, quedaban diez minutos y veintitrés segundos. Dallas anotó dieciséis puntos después. Esas yardas existieron. El marcador en el que llegaron también.',48,16],
    ['VEREDICTO','Una derrota maquillada','Mi lectura: los Packers marcaron el ritmo desde la primera serie y Dallas maquilló la distancia al final. Para ti, ¿lo rompió la intercepción de Savage o ya se veía venir con la primera posesión?',48,32]
   ],
   cards:[null,{name:'YARDAS TOTALES · FINAL',labels:['PACKERS','COWBOYS'],values:[415,510],note:'El marcador en la jugada de Savage: 27–0'},{name:'JORDAN LOVE',tiles:[['21','pases intentados'],['3','pases de touchdown']],note:'Green Bay se puso 48–16 en el último cuarto.'}]
 },
 soccer:{
   post:[
    ['GANCHO','Un triplete no basta','Mbappé marcó los tres goles del Madrid y el Madrid perdió. Cuando el Barça se puso por delante, usó justo el arma que amenazaba con hundirlo: el contragolpe.',4,3],
    ['LA PRUEBA','Del 0–2 al empate','Al minuto catorce, Mbappé ya llevaba dos. El Barça no empató repitiendo una jugada. Eric García descontó de cabeza tras un córner. Luego Lamine Yamal recibió por derecha y clavó el empate con la zurda al treinta y dos.',2,2],
    ['EL CONTRASTE','Dos goles en dos minutos','Dos minutos después, Pedri inició la contra que acabó en el tres a dos de Raphinha. El brasileño firmó el cuarto al filo del descanso. El Barça tuvo veintitrés remates contra nueve, pero para dar el golpe de la ventaja no necesitó una posesión larga.',3,2],
    ['VEREDICTO','Controlar también es reaccionar','Mi lectura: Mbappé castigó al Barça, pero el Barça tuvo más formas de hacer daño. ¿Qué te pesó más: el triplete o cómo cambió el partido entre el descuento de Eric García y el descanso?',4,3]
   ],
   cards:[null,{name:'LA REMONTADA · PRIMER TIEMPO',tiles:[['14′','Madrid 2–0'],['32′','Lamine: 2–2']],note:'El descuento de Eric García llegó al 19′.'},{name:'REMATES TOTALES · FINAL',labels:['BARÇA','MADRID'],values:[23,9],note:'Raphinha puso al Barça arriba al 34′.'}]
 },
 mlb:{
   post:[
    ['GANCHO','El out que no llegó','Gerrit Cole llegó al quinto inning sin permitir un hit y con cinco carreras de ventaja. Salió de esa entrada con el juego empatado. ¿Lo más raro? Cuando los Dodgers anotaron la primera, todavía iban perdiendo por cuatro.',7,6],
    ['LA PRUEBA','De 5–0 a 5–5','Aaron Judge dejó caer un elevado. Con las bases llenas, Cole ponchó a Gavin Lux y a Shohei Ohtani. Ya tenía dos outs. Mookie Betts rodó suave hacia primera y Cole no cubrió la base. Entró una y el inning siguió. Freeman y Teoscar Hernández empujaron otras cuatro.',5,5],
    ['EL CONTRASTE','Dos elevados cambian la serie','Pero eso empató el partido, no lo ganó. Los Yankees volvieron a ponerse arriba. En el octavo, los Dodgers empataron con un elevado de sacrificio de Lux y se adelantaron con otro de Betts. Ninguna de esas dos jugadas necesitó un hit.',7,6],
    ['VEREDICTO','El precio de regalar un out','Mi lectura: Nueva York no pudo conseguir el último out cuando lo tenía cerca. Los Dodgers decidieron el juego entregando dos outs a cambio de carreras. ¿Qué recordarías primero: el quinto inning o cómo remataron en el octavo?',7,6]
   ],
   cards:[null,{name:'QUINTO INNING',tiles:[['5','carreras de LA'],['0','carreras limpias']],note:'Del 0–5 al 5–5, con dos outs antes de la primera.'},{name:'OCTAVO INNING',tiles:[['1','elevado de Lux'],['1','elevado de Betts']],note:'Dos elevados de sacrificio. Resultado final: 7–6.'}]
 }
};
export const freeTemplate={
 sport:'TEMA LIBRE',group:'REFLEXIÓN PERSONAL',title:'Lo que sí vale tu tiempo',code:['LIBRE'],teams:[],colors:['#f1c68a','#b6cbff'],
 groupId:'libre',date:'Guion de ejemplo',source:'',link:'',cover:'Lo que sí vale tu tiempo',
 post:[
  ['GANCHO','Hacer espacio','Hay cosas que no abandonas porque hayan dejado de gustarte. Las abandonas porque te acostumbras a ponerlas al final de la lista.'],
  ['IDEA','Que quepa en tu día','Y cuando por fin tienes media hora libre, te parece tan poca que ni la usas. A veces lo que te hace bien no necesita una tarde entera. Solo necesita un lugar en tu día.'],
  ['CONTRASTE','No tienes que recuperar todo','No hace falta recuperar la vida de antes para volver a hacer algo que disfrutas. Puedes hacerlo en pequeño. Lo importante es que siga teniendo un espacio que sea tuyo.'],
  ['CIERRE','¿Qué recuperarías?','Si tuvieras veinte minutos solo para ti esta noche, ¿qué harías que no haces hace tiempo?']
 ],pre:[]
};
Object.assign(editorial.nfl,{
 preLink:'https://www.packers.com/news/dope-sheet-packers-face-cowboys-in-dallas-wild-card-2023',
 pre:[
  ['GANCHO','¿Cómo rompes una racha de 16?','Dallas lleva dieciséis victorias seguidas en casa. Si Green Bay quiere romper esa racha, el partido no tiene por qué empezar con Jordan Love lanzando profundo.'],
  ['PRIMER DATO','El partido de Aaron Jones','Dallas es el segundo sembrado y Green Bay el séptimo. Pero Aaron Jones llega con tres partidos seguidos de al menos cien yardas terrestres. Y ya le había corrido cien o más a Dallas en cada uno de sus tres enfrentamientos.'],
  ['CLAVE TÁCTICA','El tercer intento decide','Si Jones gana cuatro o cinco yardas en los primeros intentos, Love puede jugar con la amenaza de la carrera. Si Dallas lo frena y fuerza terceros intentos largos, la defensa sabe qué viene: pase. Ahí cambia el partido.'],
  ['CIERRE','Mira las primeras diez','Voy a mirar las primeras diez jugadas de Green Bay. ¿Tú abrirías con Jones o irías a buscar un pase largo de entrada?']
 ],
 preCards:[null,{name:'ANTES DEL PARTIDO',tiles:[['16','victorias de Dallas en casa'],['3','juegos de Jones con 100+']],note:'Dos rachas que llegan intactas al cruce.'}]
});
Object.assign(editorial.soccer,{
 preLink:'https://www.fcbarcelona.com/en/news/4262436/preview-fc-barcelona-v-real-madrid',preSource:'FC Barcelona',
 pre:[
  ['GANCHO','Cuatro puntos. Cinco días.','Cuatro puntos separan al Barça del Madrid. Pero al Barça también lo separan apenas cinco días de un partido de ciento veinte minutos en Milán.'],
  ['PRIMER DATO','Tres Clásicos, tres victorias','El Barça ganó los tres Clásicos anteriores: cuatro a cero en Liga, cinco a dos en Supercopa y tres a dos en Copa. Eso explica por qué quiere imponer su juego otra vez. No explica cuánto puede sostenerlo después del martes.'],
  ['CLAVE TÁCTICA','Cuando pierde la pelota','Yo miraría lo que pasa cuando el Barça pierde la pelota. Si la recupera rápido, obliga al Madrid a jugar lejos de Mbappé. Si el Madrid supera esa primera presión, puede encontrar metros abiertos para correr.'],
  ['CIERRE','El ritmo sin pelota','Si gana el Barça, la diferencia sube a siete con tres jornadas por jugar. Si gana el Madrid, baja a uno. Para mí la pregunta es: ¿quién consigue jugar a su ritmo sin la pelota?']
 ],
 preCards:[null,{name:'ANTES DEL CLÁSICO',tiles:[['4','puntos de diferencia'],['120','minutos en Milán']],note:'El partido en Milán fue cinco días antes.'}]
});
Object.assign(editorial.mlb,{
 preLink:'https://www.mlb.com/news/dodgers-vs-yankees-world-series-game-5-starting-lineups-and-pitching-matchup',
 pre:[
  ['GANCHO','Antes que los bates, Cole','Los Yankees hicieron once carreras anoche. Para mandar la Serie Mundial de vuelta a Los Ángeles, yo miraría primero el brazo de Gerrit Cole.'],
  ['PRIMER DATO','Otra vez Cole contra Flaherty','Los Dodgers van arriba tres a uno. Cole y Jack Flaherty vuelven a abrir, como en el Juego Uno. Aquella noche Cole permitió una sola carrera y llegó hasta la séptima entrada. Su equipo perdió en la décima.'],
  ['CLAVE TÁCTICA','Quién aprovecha al abridor','Cole puede mantener a raya a Los Ángeles, pero su equipo tiene que aprovechar mientras él siga en la lomita. Si Flaherty evita un rally temprano, los Dodgers pueden seguir jugando sin apuro.'],
  ['CIERRE','La séptima o el primer golpe','Si estás en el Bronx, ¿qué te tranquiliza más: que Cole llegue a la séptima o que tu equipo anote primero?']
 ],
 preCards:[null,{name:'SERIE MUNDIAL · ANTES DEL JUEGO 5',tiles:[['3–1','ventaja Dodgers'],['11','carreras de NY en Juego 4']],note:'Nueva York necesita ganar para seguir en la serie.'}]
});
